Let me analyze the situation carefully and write a new bot.js.

Key context: next round is squad2, 6v6, no shrinking, 4 maps, KOTH with hill (radius 92, shifts every 18s, 10 pts/sec per team when exclusively holding, target 100). Friendly fire off. Pickups: heal at (560,360), shield (220,360), rapid (900,360), respawn every 7s random, max 6.

My assignment: flank (侧翼), Sol upper, M4 lower, crossfire from cover, retreat at hp<40%, scout on hill shift. Radio codes: 1集火, 2轮换, 3转点, 4让包, 5顶圈.

Critically important: scoring. Individual points: kill +3, damage per 100 effective damage +1, hill personal score per 25 +1. Team win +5 for effective contributors, +1 survive. So I need damage + kills + hill contribution. Note "防划水": need at least one of damage/kill/hill contribution to get team reward.

Wait — hill contribution: hill.scores[self.botId] personal contribution. When team exclusively holds, teammates in circle share personal contribution. So being in circle gives me personal points too: 10 pts/sec team, shared among teammates in circle. If I'm alone in circle, I get 10/sec → 25 pts = +1 score per 2.5 sec. That's actually significant: over 90 sec that's 36 pts = +1.44 score. Hmm, small. Damage: each 100 damage = 1 point. 100 hp enemies, so a kill = 3 + 1 = 4 points. Damage is where points are. So M4's role as flank damage dealer is right; but I should also dip into the hill sometimes when it's cheap — actually the personal hill score per 25 = 1 point is low value vs damage. But team win is +5 and surviving +1. Team win is the big prize: 100 team points needs 10 seconds of exclusive hold... wait target 100, 10/sec → 10 seconds of exclusive holding wins the match! That's fast. Hmm, hill shifts every 18 sec. So a match could be won in ~10-20 sec of holding. That means the fight is entirely about the hill. Actually wait, the hill must be contested-free. With 6v6 both teams rushing the center circle, it'll be contested constantly. Contested = no scoring. So the real game: clear enemies out of the circle, hold it.

Hmm, but actually with 12 tanks in a 92px radius circle... it's crowded. So holding requires killing. Damage matters hugely because you win by clearing the circle.

Also full elimination wins. So damage + kills = everything, plus the win bonus.

Key design considerations for the new controller:
1. No shrinking zone → zone irrelevant; but keep code generic (zone may be active). Must handle rulesVersion change: recompute on first frame and version change.
2. Friendly fire off → don't avoid allied bullets; can shoot through allies. But bullets don't hurt allies anyway. In dodge, skip same-team bullets (already done).
3. Hill logic: I'm flank. My job: shoot enemies in/near the hill, stay at ~200-260 px from hill, preferably on my side flank (lower), stay behind cover if possible, retreat when hp low.
4. Keep my strong points: hit rate 41.1%, stuck 0.84%, ricochet 15 hits. Direct-fire priority with ricochet fallback — with bounces=1 and no ricochet bonus, keep ricochet as fallback (ricochet hits give no extra damage but do count as hits; they still are 14 damage). Fine.

The big problem in the last round: survival 16.79s. I died at tick 323, 1654, 429, 915, 1370, 854, 940, 208, 538, 477, 823... Average death ~ 16.8s. In boss mode, everyone was a hunter or boss with 13 tanks, dying fast. Now 6v6, but enemies will focus me if I'm exposed.

Diagnosis of the death snapshots: In many deaths I was at 100 → 66 → 32 → 0 within ~60-90 frames, taking 33.6 damage per hit (boss damage multiplier 2.4 → 14*2.4=33.6). Now damage is 14 per hit, so 100 hp = 8 hits. Much more survivable. Good.

The previous code's biggest weaknesses:
- Dodging: only 25 directions + stay, 0.9s lookahead, penalty weights. In deaths, incoming bullets were visible and I often didn't dodge (e.g., match 1 death: incoming bullets existed for many frames and I moved toward/away along same axis). Move direction choice weights: s = -pen + dot*24. The problem: dodging perpendicular is needed. Actually it did pick among 25 directions. But `move` with reverse hysteresis could turn dodge into oscillating. Also spd=0.6 when dir.d<40.
- The "rev" hysteresis makes chassis flip between forward/reverse, which at high angular diff causes zero net displacement (qwen's complaint). My own stuck ratio was fine though.
- Position evaluation: `prefRange` 230 for hunters; now in squad2, hill radius 92 and I want to be within ~150-260 of hill but with LOS to hill area.
- Fire discipline: fires when current turret trace hits any enemy with slack. Fine.

Let me think about what actually matters most for this round:

A) Survive longer: 16.8s average is terrible. With 6v6 and 14 damage/hit, I should survive much longer if I keep distance and use cover. Key: don't stand in the open center of the map with 6 enemies shooting. Keep at 220-300 from nearest enemy, prefer positions where only 1-2 enemies have LOS.

B) Contribute hill: occasionally step into hill when few enemies near? The team assignment says I don't hold the hill. But hill personal score: being in circle while team holds exclusively gives personal contribution. If the whole team is in the circle and nobody else, we get 10/s. Actually the flank role is fine for scoring via damage.

Actually, let me reconsider: maybe I should opportunistically enter the hill when it's safe (no enemies within X of hill) — because it's +1 pt per 25 personal hill score, and it also helps team win. Team win = +5 which is bigger than anything else. Since hill target 100 at 10/s means the match can end very quickly, contesting/clearing the hill is THE win condition. But my captain assigned flank. I'll implement: flank position at ~200-280 px from hill center on the lower side, with LOS; if hill has no enemy within ~200 px and enemy count near hill ≤ 1 and my hp > 60, step into hill edge to add hold time; if hp < 40% retreat toward heal / behind allies.

Also 18s hill shift: hill.nextShiftTick tells when it shifts. I should pre-position toward the new... but we don't know the next location. So on shift, I move to re-establish flank around new hill. Also say "3" radio on shift? Radio codes: say ≤24 chars. Codes are digits; say "3转点" on shift, "1" when focus target, "2" when rotating (hp low), "4" yield heal, "5" step into circle. I'll implement with a cooldown so I'm not spamming. Note allies[].say readable; I could also parse ally "1" to focus their target... too complex; but I can implement focus: if an ally says "1", focus the enemy nearest the hill? Simpler: my focus logic naturally targets enemies in hill. I'll add: read ally say containing "1" → increase weight on enemies within hill (already). Keep simple: target priority = enemies in/near hill (contest denial), low hp, close, visible.

C) Fire control improvements: my hit rate 41.1% was good. Keep the plan search (direct lead + full-circle sweep with ricochet). Improve: also consider brick-breaking? Not needed. Keep blocked shot ratio low: don't fire if the muzzle trace is blocked (already handled by requiring hit prediction from current turret angle). One improvement: only fire when turret angle is within tolerance of the plan angle (the current code checks actual turret trace hit — good).

Efficiency: my avg 1.0 ms, max 6.5 ms, timeout limit 16ms. The plan search runs when cd<=0.35 every 4 ticks. Fine. But in 6v6 with 6 enemies, cands slice(0,3) for hunters; maybe use 4. Also add hill-aware target value.

D) Movement/pathing: keep A* on tiles. Fine. Movement: keep full throttle, reverse hysteresis. Add improvement: when the desired direction is roughly sideways and turret... chassis independent, fine.

E) Dodging: improve with better bullet threat handling: compute for each enemy bullet whether it will pass within R+3+margin of my future positions along candidate paths; use more candidate directions (16) plus stay plus reverse-ish; weight by imminence. Current implementation is decent. I'll refine: use per-step checks with index into traced buffer (already), increase lookahead to 1.0s, and add stronger penalty for hits with t<0.4. Also add: when no threats and goal reached, strafe perpendicular (already).

A real issue: my dodge candidates assume speed TS along direction, but actual movement requires turning the chassis (turn rate 3.8 rad/s) so displacement in first 0.3s is limited. The sim ignores turn latency → overestimates dodge. Better: simulate candidate as: reach direction after turnDelay (|angle diff|/3.8), then move. I'll incorporate: t_eff = max(0, t - delay) for displacement, and if delayed, candidate can't escape anyway. This makes dodge choices more honest. Also allow "reverse" implicitly since candidates cover all directions and chassis picks forward/reverse.

F) Retreat behavior: hp < 40% → move away from enemies toward heal pickup if exists, else toward own half / behind allies. Say "2" (rotation) once.

G) Pickups: shield at (220,360) / rapid at (900,360) — which side is mine depends on spawn half. Use "己侧" = the pickup closer to my spawn side; determine by team side: I can infer from initial position at tick 0 (me.x relative to center) — store memory.side = sign(me.x - W/2) at first frame. My side's pickup = shield (220,360) if I spawned left (x<560), rapid (900,360) if right. Good: HY takes those, but I'm flank and should also grab them if close/needed. Priority: heal when hp<70, shield if none, rapid if no rapid. But avoid stealing heal from low-hp allies: skip heal if an ally with lower hp is closer (say "4" yield).

H) Unstick: keep.

I) Say messages: at start "侧翼就位，集火进圈" (≤24 chars). On kill: "收一个，下一位". On hill shift: "3转点". On low hp: "2轮换". Keep say minimal and cooldown 60 frames.

Now, importantly: must handle rulesVersion change / recompute. Implement memory.rv check → reset caches (path, plan, eval).

Also must handle mode squad2 where hill exists: state.hill may be present with active flag.

Let me design the position evaluation (evalPos) for squad2 flank:
- Anchor: hill center (or map center if no hill).
- Candidates: tile centers within safe area (zone if active else whole map), free for circle R.
- Score:
  - distance to hill: prefer ring 150..260 from hill center → penalty |d - 210|*0.5 (flank outside the circle but close enough for accurate fire).
  - my flank side: I want lower side (Sol takes upper). Which is "lower" — y larger. So prefer y > hill.y, penalty for y < hill.y - 40 (unless hill near bottom). Also keep x on my own half-ish to avoid overextension: penalty for x beyond enemy half? Rather: penalty for being within 150 px of nearest enemy.
  - nearest enemy distance: penalty if < 160 (strong), and prefer ~230.
  - LOS to hill center (and to lead): bonus 30.
  - cover: bonus if adjacent to steel/brick (wallAdj) — for flank, cover is good (peeking). Previously penalized wallAdj for boss-hunter mode. Now in squad2 being near a wall is good for cover but risks blocked shots. Compromise: prefer positions with LOS to hill AND near a wall (within 1 tile) → +10.
  - avoid mud (-40), avoid map edge.
  - avoid crowding allies (<70px): -crowd.
  - if hp low: prefer positions farther from enemies (pref distance grows to 320) and closer to heal pickup.
- Bonus for "enemy count with LOS to candidate" — prefer fewer. Compute cheaply: for top 6 candidates, count enemies with clear LOS within 400 → penalty 12 each. That's a good survival factor: reduces incoming fire. Let's implement for top ~8 candidates.

Time budget: evalPos over tiles step 2 → 14x9=126 candidates, each with enemy loop (6) → cheap. Top 8 with LOS checks ×6 enemies × losClear (~30 samples) = 1440 grid lookups. Fine, run every 8 ticks.

Fire: plan search every 4 ticks when cd<=0.35: cands up to 4 enemies × 9 angles + 180 sweep + 17 refine = ~233 traces, each up to maxT/DTS = 1.6/(4/360)=144 steps → ~33k steps + hitScan over 4 enemies × 144 = fine. ~1ms. OK. Maybe reduce sweep to 120 directions for squad (12 tanks). Keep 150.

Target value for squad2:
v = 120 - d*0.06
+ in-hill bonus: if enemy within hill radius+30 → +45 (deny contest / kill holders)
+ if hill contested and enemy in hill → +25 more
+ low hp bonus: hp<=30 → +50, hp<=60 → +20
+ LOS already filtered by hit prediction
- out of zone penalty if zone active
+ stickiness +20 for current target
+ if enemy has shield: -10 (shield absorbs one hit; still worth shooting)
- distance factor: prefer closer for accuracy: use d*0.10.

Fire discipline: only fire when predicted hit on current turret angle, and prefer not firing at shielded enemies? Shield blocks one hit, still fine.

Now the flank side determination: captain said Sol upper, M4 lower. My side = "lower" = larger y. I'll bias candidate y relative to hill: score += clamp((y - hill.y) / 100, -1, 1) * 18 → prefer below hill. If hill is at bottom edge (y > H-160), then lower flank has no room → flip to upper (memory flips bias automatically since candidates below are limited; I'll just let the bias be, but if hill.y > H - 170 use upper).

Also "换点先探路" (I scout on shift): when hill shifts, immediately recompute goal around new hill and move; say "3转点". Since new hill location unknown until shift, just re-evaluate. I'll set memory.evalT = -999 on hill position change to force re-eval.

Retreat logic (hp < 40%): goal = best heal pickup if reachable & not claimed by a lower-hp ally closer; else a point away from enemies toward my side/own spawn direction, at distance ~320 from nearest enemy. Also reduce fire? Keep firing when safe.

Let me also handle "enemies empty" (all dead or not visible): move into hill to hold (if hill active) — good for scoring contribution.

And when hill is ours exclusively and few enemies near: I step into hill to add hold? Personal contribution split among in-circle teammates — if I'm in the circle with 2 allies, my share is 1/3 of 10/s. If I stay outside, they split 10/s between 2. Team score identical. Personal: joining adds 10/3 per sec ≈ 0.13 pts/s → over 20s = 2.7 hill pts → ~0.1 score. Negligible but free... Risk: standing in a 92px circle with 5 other allies = a bullet magnet, and being in circle makes me a target for all 6 enemies. I'll only enter the circle when no enemy within 320 px of the hill AND my hp > 70 AND enemy count alive ≤ 2. Actually low value, high risk → mostly stay flank. But there's the "防划水" rule requiring damage/kill/hill for team bonus — damage is fine.

Hmm, but consider: team win is +5 and that requires holding the hill or wiping. If the fight is going badly and our holders die, I should step in. Implement: enter hill if (number of allies currently in hill < 2) OR (enemies near hill ≤ 1). That keeps the hold alive when holders die. Good, that's "5顶圈".

Let me write the code now. I'll keep much of the existing structure (it's tested, low stuck rate) and adapt.

Structure:

```js
const D8 = [...];

function think(state, memory) {
  // --- setup, rules-version aware ---
  ...
}
```

Details to write carefully.

Grid helper: solid(r,c) = out of bounds or tile 1 or 2. Note: bricks (2) absorb bullets and can be destroyed; durability available. A* treats brick as solid — fine (they may break, path recalcs).

Also: bullets pass through mud/boost. Fine.

trace(): keep as is, with MB from rules.bounces. Boundary reflect: uses nx<2 || nx>W-2 → reflect. Keep.

hitScan: keep, with velocity extrapolation.

New: hill helpers:
const hill = state.hill && state.hill.active ? state.hill : null;
const hx = hill ? hill.x : W/2, hy = hill ? hill.y : H/2, hr = hill ? hill.radius : 92;

Enemy in hill: dist(e, hill) < hr + 20.

Dodge improvement with turn delay. Let me write:

```js
// threats: traced buffers
let wantX = dir.x, wantY = dir.y;
if (threats.length) {
  let bestS = -1e9, bx = dir.x, by = dir.y;
  const NC = 16;
  for (let i = 0; i <= NC; i++) {
    const stay = i === NC;
    const a = (i / NC) * Math.PI * 2;
    const ux = stay ? 0 : Math.cos(a), uy = stay ? 0 : Math.sin(a);
    // chassis must rotate toward (ux,uy) or reverse
    let delay = 0;
    if (!stay) {
      const dF = Math.abs(wrap(a - me.angle));
      const dB = Math.abs(wrap(a + Math.PI - me.angle));
      delay = Math.min(dF, dB) / (K.chassisTurnRate || 3.8);
    }
    let pen = 0, blocked = false;
    for (let k = 1; k <= 10; k++) {
      const t = k * 0.1;
      const te = Math.max(0, t - delay);
      const nx = me.x + ux * TS * te, ny = me.y + uy * TS * te;
      if (!stay && !circleFree(nx, ny, R)) { blocked = true; pen += 25; break; }
      ... zone penalty
      const idx = Math.round(t / DTS) - 1;
      for (const tb of threats) { ... if d < lim: pen += (lim-d)*36/(0.35+t) }
    }
    let s = -pen + (ux*dir.x + uy*dir.y)*22;
    // also if the goal direction requires big turn, small penalty for delay
    s -= delay * 6;
    if (!stay && !circleFree(me.x+ux*50, me.y+uy*50, R)) s -= 15;
    ...
  }
}
```

Note: with delay, if delayed the tank effectively stays near current position during the delay — the bullet check at early times uses near-current position which is correct. Good, more honest.

Also important: threats should include enemy bullets only (friendly fire off, same team bullets don't hurt). Keep the team filter.

Should I also dodge bullets that already bounced? trace handles with remaining bounces... careful: trace() starts with b=0 and allows MB bounces; a bullet that already bounced once (bounces=1, maxBounces=1) should not bounce again. So for threat tracing, pass remaining bounces = maxBounces - b.bounces. I need trace to accept maxBounces param. Let me generalize: trace(x0,y0,ang,maxT,buf,maxB). For my own shots use MB. For threats use Math.max(0, (b.maxBounces ?? MB) - (b.bounces||0)). Good improvement — previously over-predicted threat paths (double bounce) which wasted dodges.

Also bullet life: bullets have `life` (seconds remaining?). Use min(1.1, life) for maxT if provided. Field `life` — likely remaining seconds. I'll clamp: if (b.life != null) maxT = Math.min(maxT, b.life). Slight risk if life is in different units; bulletLifeSec=5 and typical values ~5 → seconds. Safe enough.

Fire control: searchPlan as before but:
- cands: all enemies sorted by tgtValue, take top 4.
- For each candidate: iterative lead angles, 9 samples ±0.006 → widen to ±0.01 steps for moving targets? Keep ±4*0.006 = ±0.024 rad; at 250 px, 0.024 rad = 6 px. Fine since hit radius is 21+3+3. Maybe use 7 samples of 0.008.
- Sweep 150 directions with slack 6, maxT 1.5.
- Refine ±8*0.008.
- Score: tgtValue(e) - t*40 + (hr - m)*1.0 - (b>0 ? 8 : 0).

Fire decision: as before, using current turret trace; but also require that the turret is roughly aligned: implied by hit prediction. Also add: don't waste shots at shielded enemy if nothing else? Nah.

One more: "blockedShotRatio 9.25%" — the muzzle is inside a wall sometimes? Firing when trace from me.x,me.y at turret angle immediately blocked. The fire gate requires a hit prediction, so blocked shots shouldn't happen... unless bullet spawns from muzzle offset. Fine.

Movement / goal selection:

```js
let goal = null;
const lowHp = me.hp < maxHp * 0.4;
if (zone.active && dZ > safeR + 10) { goal = toward zone }  // only if zone active
else {
  // 1. pickups (with role rules)
  // 2. low hp retreat
  // 3. hill entry when needed
  // 4. flank position eval
}
```

Let me define flank target via evalPos (returns best candidate). And "enter hill" mode: goal = point inside hill on my flank side (hill center offset 40 px toward me) — used when coverHold condition.

Pickup selection:
```js
for (const p of pickups) {
  const dp = hypot(p.x-me.x, p.y-me.y);
  if (dp > 620) continue;
  if (zone.active && hypot(p.x-zone.x,p.y-zone.y) > zone.radius - 20) continue;
  let val;
  if (p.type === 'heal') {
    const miss = maxHp - me.hp;
    if (miss < maxHp*0.25) val = 10;
    else {
      val = miss*1.3 + 50;
      // yield to lower-hp ally who's closer
      for (const a of allies) if (a.hp < me.hp - 10 && hypot(a.x-p.x,a.y-p.y) < dp) { val = 0; memory.yield = tick; break; }
    }
  } else if (p.type === 'shield') val = me.shield > 0 ? 10 : 170;
  else val = me.rapid > 0 ? 10 : 140;
  val -= dp * 0.35;
  if (val > bps) { bps = val; bp = p; }
}
```
Then: if bp && bps > 40 → goal = pickup. But don't chase pickups far from the hill while enemies in hill? Add: if bp distance > 260 and there are enemies near hill → skip unless hp low or it's shield/rapid on my side. Simple: multiply val by 0.6 if enemies within hill radius+80 exist and dp > 240.

Low-hp retreat (no heal available): goal = point that maximizes distance from enemies, biased to own side. Implement simply: evalPos with pref distance 340 and extra enemy-proximity penalty; plus bias toward my spawn side x. I'll add a `retreat` flag into evalPos that changes pref range to 330 and adds penalty per enemy within 300 with LOS.

Let me write evalPos(hill-based):

```js
function evalPos() {
  const pref = lowHp ? 330 : Math.min(250, ...);
  const cands = [];
  // scan region around hill (or zone if active)
  const cx = hill ? hill.x : W/2, cy = hill ? hill.y : H/2;
  const span = zone.active ? safeR : 9999;
  iterate r,c over whole map step 2 (14*9=126) — cheap, keeps it simple and handles hill anywhere.
  for each free tile center:
    if zone active && dz > safeR continue;
    let s = 0;
    // hill ring preference
    const dh = hypot(x-hx, y-hy);
    if (hill) {
      const want = coverHold ? 40 : 205;
      s -= Math.abs(dh - want) * 0.55;
      // flank side bias (lower)
      const sgn = memory.flank; // +1 lower, -1 upper
      s += clamp((y - hy) * sgn / 90, -1, 1) * 16;
      // don't sit in circle unless coverHold
      if (!coverHold && dh < hr + 25) s -= 60;
    }
    // enemy distance
    let de = 1e9, near = 0;
    for (const e of enemies) { const d = hypot(e.x-x, e.y-y); if (d<de) de=d; if (d<200) near++; }
    if (enemies.length) {
      s -= Math.abs(de - pref) * 0.5;
      if (de < 150) s -= (150 - de) * 2.2;
      s -= near * 10;
    }
    // allies crowding
    for (const a of allies) { const d = hypot(a.x-x,a.y-y); if (d < 80) s -= (80-d)*0.3; }
    if (grid[r][c] === 3) s -= 40;
    s -= wallAdj(x,y) * 6;       // mild: avoid tight corners
    s += openness(x,y) * 8;
    if (x<50||x>W-50||y<50||y>H-50) s -= 30;
    if (memory.cgoal && hypot(x-cgoal.x,y-cgoal.y) < 32) s += 25;  // hysteresis
    cands.push({x,y,s});
  }
  sort desc; take top 8; for each:
    bonus: LOS to hill center +30 (if hill) ; LOS to lead +25; count enemies with LOS within 420 → -14 each.
  pick best.
}
```

Careful: cands objects with x,y,s plus computed bonus; memory.cgoal hysteresis.

wallAdj now mild penalty, but I want cover: add bonus for having a wall within 1 tile AND LOS to hill? Simplify: add +10 if wallAdj in (0.125..0.5] i.e. adjacent to a wall but not in a corner... eh. Keep it simple: mild penalty and openness bonus, plus LOS-based exposure penalty which naturally prefers covered spots.

Exposure penalty: count enemies with losClear(c.x,c.y,e.x,e.y) && dist<450 → -14 each. This directly reduces incoming fire. Good.

Cost: 8 cands × 6 enemies × losClear(n=ceil(d/8)≈30 samples) ≈ 1440 lookups → trivial.

Now chassis control: keep the previous approach (full throttle, reverse hysteresis, front probe throttle). Add: when at goal (dir.d < 30) and no threats, strafe (already). Keep spd 0.6 near goal → maybe use 0.55 to avoid jitter. Keep.

Also add: avoid driving into enemy point-blank: if nearest enemy < 90 and I'm not retreating, prefer moving away — handled by threat/eval? Add in movement: if nearest enemy distance < 100 and closing, override wantX/wantY to away vector. Good simple safety (my deaths at 42 px: match 3, 9 — stuck at 42px grinding with enemy).

Add separation from allies to avoid blocking: minor.

Say logic with cooldown:
```js
let say;
if (tick < 5 && !memory.said) { memory.said = true; say = '侧翼就位，集火进圈'; }
else if (me.kills > memory.kills) { memory.kills = me.kills; say = '收一个，下一位'; }
else if (tick - memory.sayT > 90) {
  if (hillChanged) { say = '3转点'; }
  else if (lowHp && !memory.saidLow) { say = '2轮换'; memory.saidLow = true; }
  else if (coverHold && !memory.saidHold) { say = '5顶圈'; memory.saidHold = true; }
  else if (yielded) { say = '4让包'; }
  if (say) memory.sayT = tick;
}
```
Careful with `memory.sayT` init. Also avoid saying on tick<5 twice.

Also radio codes: maybe use '1' when I pick a focus target in hill? Skip to reduce noise. Actually implement: when I acquire a new lead target that is inside the hill and no ally said '1' recently... too fancy. I'll emit '1集火' once when a new focus target is in the hill and cooldown passed — it helps the team and it's in the plan. Keep it modest: say '1集火' when hill contested and my target is in hill, cooldown 120 ticks, only once per target id change.

Let me now also handle `me.rapid` (rapid>0 → cooldown halved), `me.shield`.

Unstick: keep same logic.

One more consideration: `state.hill.nextShiftTick` — I can pre-position: 5 seconds (300 ticks) before shift, move toward... unknown location. Qwen scouts. I'll just re-eval on shift. But I could bias toward map center when shift imminent (new hill is likely elsewhere; unknown). Skip. Actually: when shift is imminent (<120 ticks), reduce hysteresis so I react fast; and on shift, reset evalT and path. Fine.

Also should I handle hill shift for "scouting": on shift, say '3转点'.

Now let me handle the "prefer my own half" bias: penalty for x far into enemy half? My flank should stay roughly between hill and my side. Add: s -= max(0, (x - hx) * memory.side) * 0.12 where memory.side = +1 if I spawned on left (my side is x<center) else -1. So being deep on enemy side penalized. Good.

memory.side determination: at init, side = me.x < W/2 ? 1 : -1 (1 means my half is left, so enemy direction is +x). Set once at tick<10 in case spawn differs. Use `if (tick < 3) memory.side = ...`.

But careful: memory init on rulesVersion change also resets; fine.

Flank (lower/upper): memory.flank = 1 (lower, y greater) per plan; but if hy > H - 180, lower has no room → set flank = -1. Also if I spawn... keep.

Now write the full code. I must be careful about correctness and no undefined vars.

Let me write it out.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const inHill = (e) => hill && Math.hypot(e.x - hx, e.y - hy) < hr + 22;
```

Init block: as before plus side/flank/say fields, and T buffers (need more buffers for threats: up to ~14 bullets; allocate 24).

Let me keep T length 24 and threat loop cap at 20.

Now write everything in final form. Also note `state.rulesVersion` used.

Careful in `trace` to add maxB param:
```js
function trace(x0, y0, ang, maxT, buf, maxB) {
  const lim = maxB === undefined ? MB : maxB;
  ...
  if (b > lim) break;
```
Wait original: `if (b > MB) break;` where MB=1 means one bounce allowed: after first bounce b=1, 1>1 false → continue; second bounce b=2 >1 → break. Correct. So with lim = remaining bounces allowed. For a threat with b.bounces=1, maxBounces=1 → lim=0 → any bounce breaks. Correct.

hitScan unchanged.

Now evalPos needs `lowHp`, `coverHold` — define them before.

coverHold condition:
```js
let holders = 0;
for (const a of allies) if (Math.hypot(a.x - hx, a.y - hy) < hr) holders++;
let eNearHill = 0;
for (const e of enemies) if (Math.hypot(e.x - hx, e.y - hy) < hr + 120) eNearHill++;
const coverHold = hill && me.hp > maxHp * 0.5 && (holders < 2 || eNearHill === 0) && eNearHill <= 2 && (enemies.length <= 3 || eNearHill <= 1);
```
Hmm: `holders < 2 || eNearHill === 0` — if hill is empty of allies and enemies near ≤2, I go in. If no enemies near hill, I go in too (safe hold). Let me define:

coverHold = hill && me.hp > 0.5*maxHp && (
   (holders < 2 && eNearHill <= 2) ||
   (eNearHill === 0)
)

But careful: if holders<2 and 2 enemies near, entering a contested circle = fine, I'm shooting them at close range, and my presence doesn't score (contested). Risk: I take focus. But team needs the circle held. With hp>50% accept.

Also don't coverHold if there's a heal pickup I need (lowHp excluded already).

Now in coverHold mode, target point: inside hill, offset toward my flank side by ~35 px, and prefer staying near hill edge closest to me: goal = hill center + normalize(me - hill)*min(hr*0.6, dist).

Implementation in goal selection:
```js
if (coverHold && !pickupGoal) {
  const d = Math.hypot(me.x - hx, me.y - hy);
  if (d > 1) goal = { x: hx + (me.x - hx) / d * hr * 0.55, y: hy + (me.y - hy) / d * hr * 0.55 };
  else goal = { x: hx, y: hy };
}
```
Hmm but if I enter, dirTo will path there. Then evalPos not used. But then I'd be standing still in the circle. Strafe logic handles idle. Fine.

Else flank: evalPos every 8 ticks (or on hill change).

Ordering: zone (if active) > pickup (strong) > coverHold > flank eval.

Low HP: if lowHp and no heal pickup → flank eval with retreat params (pref 330). Also skip coverHold (already hp>50%).

Additionally, add "threat avoidance" in movement: if nearest enemy < 95 → override want dir to away + tangential.

Let me write final code now, carefully.

Also for say, need to track hill change: memory.hx/hy compare.

Let me write out the whole file.

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.4;

  if (!memory.init || memory.mid !== sc.matchIndex || memory.rv !== state.rulesVersion ||
      memory.role !== me.role || memory.map !== sc.mapIndex) {
    ... init
  }
  if (tick < 4) {
    memory.side = me.x < W / 2 ? 1 : -1;
  }
  if (hill) memory.flank = hy > H - 170 ? -1 : 1;   // hmm should not flip-flop
```

Careful: memory.flank should be stable: decide once per hill position? Just compute each frame: if hy > H-170 use -1 else 1. It changes only when hill moves. Fine.

Continue:

```js
  const clamp = ..., wrap = ...
  const solid = ...
  function circleFree ...
  function walkable ...
  function losClear ...
  function trace ...
  function hitScan ...
```

tgtValue:
```js
  const inHill = (e) => hill ? Math.hypot(e.x - hx, e.y - hy) < hr + 22 : false;
  function tgtValue(e) {
    const d = Math.hypot(e.x - me.x, e.y - me.y);
    let v = 130 - d * 0.11;
    if (inHill(e)) v += 45;
    if (hill && hill.contested && inHill(e)) v += 20;
    if (e.hp <= 30) v += 55; else if (e.hp <= 60) v += 22;
    if ((e.shield || 0) > 0) v -= 12;
    if (zoneOn && Math.hypot(e.x - zone.x, e.y - zone.y) > zone.radius) v -= 15;
    return v;
  }
```

Lead selection with stickiness.

Then A*, dirTo (same).

searchPlan: as described.

Then dodge, chassis, unstick, fire, say.

I need to be careful that `plan` uses memory.T[0] and fire uses memory.T[1], threats use T[2..]. searchPlan may be called while threats buffers are in use — searchPlan runs before threat building in code order; and fire uses T[1] after threats built (threats use T[2+]). Good, but note threat tracing happens after searchPlan in the same frame — T[2+] so no conflict.

Order in code: searchPlan (T[0]) → goal/dirTo → threats (T[2..]) → dodge → chassis → unstick → fire (T[1]) → say. Matches original.

Let me write final full code with care.

Also, movement safety: "nearest enemy < 95 → move away". Implement after dodge:

```js
  let nE = null, nD = 1e9;
  for (const e of enemies) { const d = Math.hypot(e.x-me.x, e.y-me.y); if (d < nD) { nD = d; nE = e; } }
  if (nE && nD < 95) {
    const ax = (me.x - nE.x) / (nD || 1), ay = (me.y - nE.y) / (nD || 1);
    const tx = -ay * memory.strafe, ty = ax * memory.strafe;
    wantX = ax * 0.8 + tx * 0.6; wantY = ay * 0.8 + ty * 0.6;
    const n = Math.hypot(wantX, wantY) || 1; wantX /= n; wantY /= n;
    if (!circleFree(me.x + wantX * 30, me.y + wantY * 30, R)) memory.strafe = -memory.strafe;
  }
```
Place before threats? After dodge so bullets take priority? Bullets should take priority. Put it before the dodge block but apply only when no threats... Actually combining: if threats exist, dodge handles it; else apply the point-blank escape. I'll apply point-blank escape only when threats.length === 0, else keep dodge result but add slight bias. Simpler: apply after dodge only if threats.length === 0.

Hmm, but point-blank + enemy bullets is exactly how I died (42px grinding). Dodge will handle the bullet; and if bullet comes from that enemy at 42px, dodging perpendicular is right. Keep dodge priority, but add: if nD < 95 and threats exist, bias candidates by +6 for away directions. Let me just add the away-bias term into the dodge candidate score: s += (ux*ax + uy*ay) * 10 when nD < 110. Need nE/nD computed before dodge block. Fine.

Now write the evalPos region scan. Whole map step 2: rows 18 → 9 values, cols 28 → 14 → 126 candidates. Each with enemy loop 6 + allies 5 + wallAdj (8 solid checks) + openness (8 circleFree). circleFree is a bit costly (up to 4 tiles). 126*8 = ~1000 circleFree calls → each maybe 4 iterations → fine, ~0.1ms. Runs every 8 ticks. OK.

Now, final: write the response sections.

复盘 content — must be honest, use numbers:
- Last round: rank 5, 34.13 pts, 12 kills all as boss (roleStats: bossMatches 1, bossKills 12; hunterMatches 12, hunterKills 0). That's a key insight: all 12 kills came from the single boss game; as a hunter I had 0 kills in 12 matches, 7 wins. My damage as hunter was low. And avg survival 16.79s. Hill 0 (mode had no hill).
- Deaths: 11 deaths. Cause analysis from 致命瞬间: multiple deaths at point-blank (42px: match 3 with gemini-neon, match 9 with kimi-k3-1-pro at 42.2px for 4 frames) — I was circling a wall/enemy at 42px = tank radius sum 18+24=42, i.e., physically touching. So I got stuck hugging the boss. That's the "贴脸" problem.
- Also in match 1 and 4: hp went 100→66→32→0 in ~50 frames from 33.6-dmg shots; incoming bullets were visible for 30-45 frames and I kept move=±1 with turn flipping ±1 — oscillating turn direction (turn -1 then +1) means I wasn't actually displacing perpendicular; net displacement near zero (qwen's exact complaint). Evidence: match 4 ticks 855-915: positions 490→505→479→492→498→505, x barely changes while incoming bullets tracked me; speed 57.75 (half speed = mud? 57.75 = 105*0.55 = mud! Yes mud speed 57.75). So I was on mud (mudRatio 17.19%) at half speed while dodging — dodge math assumed 105 px/s, so all dodge predictions were wrong. That's a concrete, verifiable finding: on mud, my dodge simulation used TS=105 while actual speed was 57.75, so candidates that "clear" the bullet by a few px actually don't.

That's a great, concrete finding: mudRatio 17.19%, and deaths at speed 57.75 in matches 1, 4, 6(?), 7, 13. Fix: compute local speed scale from the tile under me (mud → ×0.55, boost ×1.45) and use it in the dodge sim; also add mud tiles as heavy penalty in evalPos (already -40) and in pathing (1.7 multiplier already).

- Also: dodge ignored the remaining-bounce count for threat bullets (I traced them with a full extra bounce), so I predicted phantom second-leg threats and wasted dodges. Speculative but plausible — flag as 猜想? It's a code fact (trace used MB regardless of b.bounces). I'll state it as a code defect I fixed, marked as likely-wasteful but unverified.

- Also: blockShotRatio 9.25% — fire gate exists; leave.

Numbers to verify next round: hits/shots ≥ 40%, mud time ratio < 10%, avg survival > 40s, deaths at <60px distance count, hill contribution (should be small but >0 when I cover), damage share.

What to change:
1. Dodge sim uses actual speed scale (mud/boost) + chassis turn delay + correct remaining bounces.
2. Never sit at point-blank: hard push-out when nearest enemy < 95, plus evalPos penalty.
3. Flank geometry for squad2: sit ~200px from hill, lower side, low exposure (penalize each enemy with LOS), step into hill only when holders <2 or no enemies near.
4. Target priority on hill occupants + low hp.
5. Retreat at hp<40% toward heal, yield heal to lower-hp closer ally (say 4).
6. Radio codes.

Also note: 6v6 no friendly fire means I can fire through allies — no ally-avoidance in fire gate (previous code had none). Good.

Also: previous 12 kills were all as boss (900hp, 2.4x damage). As hunter I contributed 0 kills in 12 matches — my hunter damage was low (per-match damage dealt 42-210 as hunter). So in squad2 my hunter firepower needs to matter: keep hit rate 41% and shoot more (cooldown 0.82s → fire whenever a hit is predicted).

Now let me write the code. I'll be thorough but compact.

Full code:

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.4;

  if (
    !memory.init ||
    memory.mid !== sc.matchIndex ||
    memory.rv !== state.rulesVersion ||
    memory.role !== me.role
  ) {
    memory.init = true;
    memory.mid = sc.matchIndex;
    memory.rv = state.rulesVersion;
    memory.role = me.role;
    memory.path = null;
    memory.pgr = -1;
    memory.pgc = -1;
    memory.pathT = -999;
    memory.cgoal = null;
    memory.evalT = -999;
    memory.tgtId = null;
    memory.plan = null;
    memory.planT = -999;
    memory.lastPos = { x: me.x, y: me.y };
    memory.stuckT = tick;
    memory.wantHist = [];
    memory.escUntil = 0;
    memory.escTurn = 1;
    memory.escMove = -1;
    memory.rev = false;
    memory.strafe = 1;
    memory.kills = me.kills || 0;
    memory.said = false;
    memory.sayT = -999;
    memory.saidLow = false;
    memory.saidHold = false;
    memory.yieldT = -999;
    memory.side = me.x < W / 2 ? 1 : -1;
    memory.hx = hx;
    memory.hy = hy;
    memory.g = new Float32Array(rows * cols);
    memory.f = new Float32Array(rows * cols);
    memory.came = new Int16Array(rows * cols);
    memory.st = new Uint8Array(rows * cols);
    memory.T = [];
    for (let i = 0; i < 26; i++) {
      memory.T.push({ x: new Float32Array(220), y: new Float32Array(220), b: new Uint8Array(220), n: 0 });
    }
  }
  if (tick < 4) memory.side = me.x < W / 2 ? 1 : -1;
  const side = memory.side;
  const flank = hy > H - 170 ? -1 : 1;
```

Wait: memory.side: "1" means I spawned left, enemy side is +x. Penalty for being beyond hill toward enemy: s -= max(0, (x - hx) * side) * 0.12.

Then helpers. Then:

```js
  // 地形速度系数：躲弹模拟必须用真实速度
  const tileAt = (x, y) => {
    const c = Math.floor(x / ts), r = Math.floor(y / ts);
    if (r < 0 || c < 0 || r >= rows || c >= cols) return 0;
    return grid[r][c];
  };
  const spdAt = (x, y) => {
    const v = tileAt(x, y);
    const sc2 = v === 3 ? (A.mudSpeedScale || rules.mudSpeedScale || 0.55)
      : v === 4 ? (A.boostSpeedScale || 1.45) : 1;
    return TS * sc2;
  };
```
Hmm A.tiles has mudSpeedScale. Use `const TILES = A.tiles || {};` and `TILES.mudSpeedScale`. Also rules may not have mudSpeedScale. Use constants? modeConfig has mudSpeedScale. I'll check several sources:
```js
  const MUD = (A.tiles && A.tiles.mudSpeedScale) || K.mudSpeedScale || 0.55;
  const BOOST = (A.tiles && A.tiles.boostSpeedScale) || K.boostSpeedScale || 1.45;
```
Good.

Then also apply to movement? The engine applies it; I just need it in dodge sim. Also in the "spd" throttle.

Now the dodge sim uses per-step speed: for each step k, nx = prev + u*spd*0.1 where spd from tile at prev position. Simpler: use spdAt at the step's position from previous iteration. I'll do incremental:
```js
let px = me.x, py = me.y;
for (let k = 1; k <= 10; k++) {
  const t = k * 0.1;
  if (t > delay) {
    const v = spdAt(px, py);
    const dtm = Math.min(0.1, t - Math.max(delay, t - 0.1));
    px += ux * v * dtm; py += uy * v * dtm;
  }
  ...
}
```
That's clean: displacement only accumulates after delay, using local speed.

Then blocked check on (px,py).

Bullet check at time t uses idx = round(t/DTS)-1.

Zone penalty: if zoneOn and hypot(px-zone.x,py-zone.y) > zone.radius - 12 → pen += 40.

Exposure: also add penalty if the candidate ends in a position with more enemy LOS? Too costly. Skip.

Now write everything out fully. Also `memory.T` size 26: threats use indices 2..25 → up to 24 bullets; cap loop.

Fire gate: keep as before but also handle `enemies.length`.

Let me write the final code.

```js
  // ---------- 目标点 ----------
  let goal = null;
  let pickGoal = null;
  if (zoneOn && dZ > safeR + 10) {
    const k = dZ > 1 ? Math.min(0.8, (safeR * 0.8) / dZ) : 0;
    goal = { x: zone.x + (me.x - zone.x) * k, y: zone.y + (me.y - zone.y) * k };
  } else {
    let bps = 30, bp = null;
    const eHill = ... count enemies near hill
    for (const p of pickups) { ... }
    if (bp) { goal = {x: bp.x, y: bp.y}; pickGoal = bp; }
    else if (coverHold) { ... }
    else if (!enemies.length && hill) { goal = {x:hx,y:hy}; }
    else {
      if (tick - memory.evalT >= 8 || hillMoved) { const c = evalPos(); memory.evalT = tick; if (c) memory.cgoal = {x:c.x,y:c.y}; }
      goal = memory.cgoal;
    }
  }
```
hillMoved: compute before: `const hillMoved = hill && (Math.abs(hx - memory.hx) > 1 || Math.abs(hy - memory.hy) > 1); if (hillMoved) { memory.hx = hx; memory.hy = hy; memory.evalT = -999; memory.path = null; memory.saidHold = false; }`

Also when no enemies and no hill → goal center.

Now coverHold computed before goal selection.

Let me finalize code text. I'll write it all in one go and double check syntax mentally.

Also potential issue: `evalPos` uses `lowHp` and `coverHold` from closure — fine.

Say logic at end.

One more: `fire` gate requires cd <= 0.02. Also with rapid, cooldown halves — engine handles.

Let me also add: don't fire if a same-team ally is directly in the muzzle line within 40px? Friendly fire off, no need.

Write final answer. Sections: 复盘与思考, 战术笔记, 赛后发言, code.

赛后发言: 1-2 sentences, ≤24 chars each for say? No — 赛后发言 is the lounge message, can be longer. Keep it short, taunt someone. "上轮12杀全在泰坦局，猎人局零杀，这轮6v6我把人头补上。astra，收我两次的账先记着。" That's fine, mentions astra (blue captain, now enemy). Good.

Now the notes.md full text — rewrite for squad2.

Let me write out the code completely and carefully.

Code:

```javascript
const D8 = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
];

function think(state, memory) {
  const A = state.arena;
  const grid = A.grid, ts = A.tileSize, cols = A.cols, rows = A.rows;
  const W = A.width, H = A.height;
  const me = state.self, rules = state.rules, K = state.constants || {};
  const TILES = A.tiles || {};
  const sc = state.scenario || {};
  const tick = state.tick || 0;
  const BS = rules.bulletSpeed || 360;
  const TS = rules.tankSpeed || 105;
  const R = me.radius || K.tankRadius || 18;
  const MB = rules.bounces === undefined ? 1 : rules.bounces;
  const STEP = K.bulletStep || 4;
  const DTS = STEP / BS;
  const TURN = K.chassisTurnRate || 3.8;
  const MUD = TILES.mudSpeedScale || K.mudSpeedScale || 0.55;
  const BOOST = TILES.boostSpeedScale || K.boostSpeedScale || 1.45;
  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const maxHp = me.maxHp || rules.maxHp || 100;
  const cd = me.cooldown || 0;
  const zoneOn = !!(state.zone && state.zone.active);
  const zone = zoneOn ? state.zone : { x: W / 2, y: H / 2, radius: 4000 };
  const dZ = Math.hypot(me.x - zone.x, me.y - zone.y);
  const safeR = Math.max(zone.radius - 40, zone.radius * 0.68);
  const hill = state.hill && state.hill.active ? state.hill : null;
  const hx = hill ? hill.x : W / 2;
  const hy = hill ? hill.y : H / 2;
  const hr = hill ? hill.radius : 92;
  const lowHp = me.hp < maxHp * 0.4;
  ...
```

I'll now assemble the final answer. Must double-check no use of undefined `memory.T[ti]` etc.

For threats:
```js
  const threats = [];
  let ti = 2;
  for (const b of bullets) {
    if (b.owner === me.id) continue;
    if (b.team && me.team && b.team === me.team) continue;
    if (ti >= memory.T.length) break;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 20) continue;
    if (Math.hypot(b.x - me.x, b.y - me.y) > 520) continue;
    const buf = memory.T[ti++];
    const rem = Math.max(0, (b.maxBounces === undefined ? MB : b.maxBounces) - (b.bounces || 0));
    let mt = 1.1;
    if (typeof b.life === 'number' && b.life > 0) mt = Math.min(mt, b.life);
    trace(b.x, b.y, Math.atan2(b.vy, b.vx), mt, buf, rem);
    if (buf.n) threats.push(buf);
  }
```
Careful: trace with maxT small could give n=0 → skip. Also buf index uses ti++ even if skipped; fine.

Note: if b.life is in seconds and small, ok.

Dodge: NC=16 → 17 candidates × 10 steps × threats (up to 24) = 4080 distance checks. Fine.

Let me write the whole thing now for real.

Also for `openness` and `wallAdj`, keep.

evalPos:

```js
  function evalPos() {
    const pref = lowHp ? 330 : 235;
    const cands = [];
    for (let r = 0; r < rows; r += 2) {
      for (let c = 0; c < cols; c += 2) {
        if (solid(r, c)) continue;
        const x = c * ts + ts / 2, y = r * ts + ts / 2;
        if (!circleFree(x, y, R)) continue;
        const dz = Math.hypot(x - zone.x, y - zone.y);
        if (zoneOn && dz > safeR) continue;
        const dh = Math.hypot(x - hx, y - hy);
        let s = 0;
        if (hill) {
          s -= Math.abs(dh - 205) * 0.5;
          if (dh < hr + 30) s -= 70;
          s += clamp(((y - hy) * flank) / 90, -1, 1) * 16;
        } else {
          s -= dz * 0.15;
        }
        s -= Math.max(0, (x - hx) * side) * 0.12;
        let de = 1e9, near = 0;
        for (const e of enemies) {
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < de) de = d;
          if (d < 210) near++;
        }
        if (enemies.length) {
          s -= Math.abs(de - pref) * 0.45;
          if (de < 150) s -= (150 - de) * 2.2;
          s -= near * 10;
        }
        for (const a of allies) {
          const d = Math.hypot(a.x - x, a.y - y);
          if (d < 80) s -= (80 - d) * 0.3;
        }
        if (grid[r][c] === 3) s -= 45;
        s -= wallAdj(x, y) * 6;
        s += openness(x, y) * 8;
        if (x < 50 || x > W - 50 || y < 50 || y > H - 50) s -= 30;
        if (memory.cgoal && Math.hypot(x - memory.cgoal.x, y - memory.cgoal.y) < 34) s += 24;
        cands.push({ x, y, s });
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.s - a.s);
    let best = null, bs = -1e9;
    for (let i = 0; i < Math.min(8, cands.length); i++) {
      const c = cands[i];
      let bonus = 0;
      if (hill && losClear(c.x, c.y, hx, hy)) bonus += 26;
      if (lead && losClear(c.x, c.y, lead.x, lead.y)) bonus += 22;
      let exp = 0;
      for (const e of enemies) {
        const d = Math.hypot(e.x - c.x, e.y - c.y);
        if (d < 460 && losClear(c.x, c.y, e.x, e.y)) exp++;
      }
      bonus -= exp * (lowHp ? 22 : 14);
      if (c.s + bonus > bs) { bs = c.s + bonus; best = c; }
    }
    return best;
  }
```

Note: `de` penalty and exposure both push away; with 6 enemies exposure penalty of 14 each could dominate → might push me very far. The `Math.abs(de - pref)*0.45` and hill ring 0.5 keep it bounded. Exposure: with 6 enemies all with LOS, exp=6 → -84, vs hill ring penalty 0.5/px → 168 px off. That's a lot. Maybe scale exposure to 9 (lowHp 16) and only count enemies within 420. Let's use 10/18. Then 6 exposed = -60 → 120px drift. Acceptable; being exposed to 6 guns is deadly.

Balance: reduce exposure weight to 10 normally, 18 when lowHp.

Also hill ring 205 vs pref 235: fine.

Now, movement goal → dirTo. Then dodge etc.

Potential concern: evalPos returns tile centers; dirTo uses A* to that tile. Fine.

Now the final say logic and return.

Let me write out the answer.

I should double check `trace` boundary handling: `if (nx < 2 || nx > W - 2) fx = true;` — bullets reflect off arena border. Keep.

Also for own shots near border, fine.

Also note: in `trace`, the `pc/pr` tracking for steel reflection: keep as-is (it worked, 15 ricochet hits).

Write it.

One more thing: `searchPlan` — add `isBoss` removal; cands top 4. Also skip enemies with shield? no.

Also for the sweep, use N=150, slack 6, maxT 1.5.

Let me write the final code block.

Also careful: in searchPlan `evalAngle` uses `tgtValue(e)`; fine.

Fire gate: also require that the predicted hit target isn't blocked... fine.

Also, add: if a same-team... skip.

Final check on `memory.T[1]` for fire and `memory.T[0]` for plan: searchPlan uses T[0] and is called before threats (T[2+]). Fire uses T[1]. OK.

Write answer now.

For 战术笔记 (notes.md full text), write concise bullets for squad2.

Length: keep the response reasonably tight but the code is long. Let's go.