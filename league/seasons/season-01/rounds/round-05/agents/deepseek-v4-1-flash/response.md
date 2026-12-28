## RAW COT 原始思考链

We need produce response with sections: ## 复盘与思考, ## 战术笔记 (full notes), ## 赛后发言, then complete javascript controller. No tools. Need analyze previous performance and what to change for squad4 3v3v3v3, 4 maps, no shrinking, hill KOTH. Must deliver complete bot.js code.

We need think deeply about strategy and code changes. Let's review previous bot and performance. Squad2 6v6, blue team with Astra, Neon, others. Got 5th, 3 wins, 3 kills, 25% hit, damage 132, hillScore 0.1 only, avg survival 19.28, stuck 1.06%, mud 10.4%. Critical failures: in map 2 died at frame 1086 after prolonged low HP (58 -> 16 -> 2 over 100+ frames) with three enemies near, kept firing? Didn't withdraw effectively; low health didn't escape, likely because tactical score and evade logic. Also hillScore almost zero; spent almost no time in hill. The team won 3 matches, but our personal contribution low hill. Need priority in squad4: team of 3, KOTH target 100, 10/sec, so 10 seconds solo = 100. Points scale: kill +3, damage /100 +1, hill contribution /25 +1, win +8, survival +1. Team hill scores. We need maximize contribution and survival, get hill time, side flank, first blood, avoid dying.

Need adapt code:
- Currently tactical scoring prefers hill inside +34, but candidate generation only inside hr± and has thresholds; yet hillScore 0.1 means rarely in hill. Why? In squad2 6v6, hill likely highly contested, danger high, low HP reductions, ally crowding, enemies near, open space penalty. Could be stuck outside by enemies or candidate score chose outside. Also pickups maybe. Need ensure team gets hill points: side role should enter hill when safe or when teammates there, especially when enemy team owns/contests. Need balance survival and hill time.

- 3v3v3v3 means 9 enemies, 2 allies. More enemies, more bullets. Friendly fire off. Need avoid crossfire, use cover, but capture hill. Hill initial center, shifts every 18s. Team scores across four teams, enemies all. Need focus on hill, not chase kills. However personal score benefit from kills/damage; team winning requires hill. Priority: stay alive, occupy hill with team, focus low HP enemies in hill.

- Death analysis: At tick 945 hp58, 58px from Helium, no incoming; commands moving, turn -1. Then at 960 move 0.42 turn -1, aim at glm. At 975 incoming two bullets, move -1. At 990 hp16, moving 0.72 turn -1; at 1005 move 0.42. Then 1020 move -1, 1035 hp2 move -1, 1050 move .72. At 1065 move1 turn -.15, 1080 fire true move1 turn -1, 1086 dead. It was surrounded by 3 enemies in close range, kept oscillating and firing at 2 hp, didn't use evasion strongly? There were threats; evade uses 16 directions and simTank, but chose directions causing wall? It moved away/forward, stuck near enemies. Core problem: when HP low (<34), should disengage aggressively out of enemy LOS, head to reload/health. Current score reduction for low HP reduces hill but only factor 0.35, still may be highest due hill. And evade only if threats predicted within 190px or incoming; it may dodge one bullet into another. Need add retreat mode when hp low or multiple enemies close: move toward safety, away from enemies / toward health, maybe even outside hill. And better threat evaluation: consider enemy firing lines, not just bullets. In critical screenshot, enemies around at 36-65px; should flee, not stay.

- In 3v3v3v3, 9 enemy bullets; must avoid. Add "retreat/low HP" tactical scoring: if hp < 30, strong penalty for candidate near enemies or open to LOS; if hp < 45 and outnumbered near, retreat. Keep survival, since death loses hill and points.

- Need ensure occupy hill. Candidate generation: radii [0.28,0.58,0.84,1.02] around hill, but inside radius 92, candidates at 0.28,0.58,0.84 = 25.8,53.4,77.3. Good. Add hill center and upper. Why hillScore .1? Maybe because hill quickly owned by team, and competition maybe contested; only 3.9 sec in hill "圈内含争夺". In map3 death and map4 zero. We can strengthen hill weight and reduce danger penalties when inside/hill majority. Also add "if hill ownerTeam is us and allies/self can hold, prioritize staying inside" but avoid clustering. We should enter hill when not heavily threatened; if enemies in hill, fight from edge/cover and clear. For side role, "side翼收割兼补点": approach from flank outside, then enter on shift or when enemies leave. Could set candidate goal to inside hill when: hill contested or enemy-owned, and we have ally inside or HP healthy; when hill owned by us and contested? Need contest enemy capture. Rule: single team exclusive scores; multiple teams in circle stop score. To deny enemy, one must enter circle. So if enemy owns, must enter to stop. But if ENTIRE 3 enemies in hill, entry suicidal if alone. Wait for ally or approach edge.

- Scores: Hill team scores not exposed for self team? hill.teamScores; currently only enemyHillScore max. We should track our team score, leading enemy, whether our team owner. Could guide aggression: if we are leading near target, hold hill/defend; if enemy leading, contest. targetScore available hill.targetScore (100). If our team >= e.g. 80, hold; if enemy near 100, must contest even risky. Need incorporate.

- Team comms: captain says radio codes: "合火"=集火前排, "锁圈"=转点强占, "退换"=残血换防, "观虎"=避战收利. We should use say with these codes? Existing say lines from previous code: "三席封上口...", "转...", "顶...", "断...", "红...". For squad4 captain set: 合火, 锁圈, 退换, 观虎. Need implement radio callouts consistent with 24 chars. E.g. at tick1: "侧翼就位，转点锁圈，合火低血". On low HP: "退换 我残血撤，补点". On shift: "锁圈 转点强占，侧翼先清". On enemy near score: "合火 集火圈内低血". On avoid fight when outnumbered: "观虎 避战收利". Need not overdo, say throttled.

- Pickups: autoPickups true means pick up automatic within radius; need route to useful pickups. In squad4, map2 has more pickups. Current pickupValue: heal 0.85*missing capped 40%, etc. Low HP retreat should target heal if within reasonable distance, else escape. Code does pickups when val>0.5, within 380, dh < hr+260 for low hp. Good. But in fight it chose hill over heal perhaps. Increase low HP heal priority and "retreat" mode. If hp <= 32, strongly prioritize heal even outside hill, maybe within 500px, and avoid enemies.

- Aiming / hit rate: 25%, 48 shots 12 hits, no blocked shot. Need limit shots to higher p. pMin currently 0.30. Hit rate 25% indicates many shots fired at p< actual? Or moving targets, lead error. Maybe lead kLead 0.86 etc; at 245 avg distance, time ~0.68s, kLead 0.85; target changes direction, miss. Could improve firing discipline and lead use. 3v3v3v3 has more targets, more shots possible; better aim at close enemies/stationary. We need not overfocus. p formula: spread = (1-kLead)*lat*t + 58*t² +12 minus targetR*0.55 (~9.9). At t=0.68, lat 100 => (0.15*100*.68=10)+26.8+12-9.9=38.9; p=21/(59.9)=0.35. With pMin .30 fires. Actual hit chance maybe lower due unpredictable movement. Lower kLead=0.85 means aiming behind target; if target changes dir, miss. For constant velocity, optimal kLead should 1.0, not 0.85. Why lower? To account for wall? This systematically aims behind moving targets, maybe hitting if target moves toward? Actually if target moving perpendicular, lead should 1.0; 0.85 underleads by 15% of displacement; at 100px/s*0.68=68px, error 10px, still within 18 radius; okay. Main misses from target direction changes. Need maybe use higher pMin for long shots, avoid shooting >400 if p low. Since no blocked shot, just firing too much at low probability. To raise hit rate target >35%, set pMin 0.38 normal, 0.30 in hill close, 0.20 threat, 0.12 kill. But damage/score may drop. With 25% hit and 48 shots, 12 hits, 132 damage (some ricochet + kill steals). To get more damage, maybe shoot more accurately. 3v3v3v3 more targets, fire opportunities; higher pMin yields fewer but better shots. Also target selection in hill, low HP.

- Ricochet: 2 hits 16 damage. Bank shots p≥0.42 only, p actual low. Could keep but maybe use only if no direct or target in hill, kill, or p≥0.5. In 3v3v3v3 walls; bank useful. But wasted shots hurt hit rate. Set bank non-kill p≥0.5, kill ≥0.28. We can keep. Also direct shot blocked by brick: current findBrickAttack breaks bricks if no direct options; good, but could waste time. In 3v3v3v3, bricks may block hill. Not priority.

- Stuck 1.06%, map2 3.5%; unstick works but may be triggered weirdly. Mud 10.4% - path cost handles mud (1/mudScale=1.82), tactical -1.4. Good. Need improve unstick: current simulation `simTank` with circleBlocked and turn; stuck check moved <0.22 for 9 frames, then 48 frames. In critical death, commands oscillated move 1, .42 etc maybe because path smoothing/node and evade. Could add if velocity low for 6 frames and move nonzero -> temporary reverse/rotate. Existing likely fine. 1.06% low, but brick maze 3.5. Improve A* brick fallback: it currently allows path through bricks, then if next node brick within 105px stops and shoots brick. But `smoothPath` may smooth path across bricks? segClear with clearR blocks bricks, so won't smooth across. Good. However plan path through bricks only if no path; findBrickAttack can shoot brick. In 3v3v3v3, avoid brick maze trap; maybe okay.

- Need consider map-specific start positions. Four quadrants symmetric spawn, teams rotate clockwise per match: NW, NE, SE, SW. We don't need spawn-specific code; waypoint to hill center. Map 0 cross fortress, map 1 brick maze, map 2 open sniper, map 3 quadrants. For map 2 open sniper, cover scarce; approaching hill center exposes to all. Need use flank and avoid open LOS. In 3v3v3v3 all four teams converge, 9 enemies; open field could be deadly. Need "观虎": early avoid center until other teams engage / bullets; control pickups; enter after enemies weakened or when shift. Captain plan: first 18s let middle circle, control pickups, then at shift enter. Actually decision says "前18秒放中圈，我和Kimi交叉集火领跑队，Flash侧翼收残抢首杀；转点全员进圈". So before 18s, maybe side flank not rush center; after shift, all enter. Our code should follow: early game (tick < 1080? first shift at 18s) avoid center unless good opportunity; prioritize pickups and side position; contest when enemy leads or hill shift. But if all teams follow "avoid center", no one scores until shift? Hill initial at center; whoever enters gets points. Capturing early could be valuable (10/s). But 9 enemies, dangerous. Team plan says avoid initial middle melee, control pickups, wait for turn point. We should implement "early caution": first ~6-8 sec (ticks < 420) avoid hill center, take pickups, flank; then assess. At 18s shift, hill moves; enter new hill.

Wait "hill.teamScores" and "nextShiftTick"; initial hill at center; it shifts every 18s. In 90s max 5 positions. If team waits 18s, no points first 18s; other team may score 100 in 10s if uncontested! Need deny. So cannot totally abandon. Team strategy likely "avoid middle brawl, wait for 18s shift to clean up and独占"; but if enemy gets hill, must contest to stop score. The key is stop leading team; in 3v3v3v3, contested stops score for all. If one team grabs early, others can enter to stop. Need enter to contest if enemy team is scoring. We can use teamScores to detect enemy score progression. If no enemies in hill, maybe capture safe. In decision: "前18秒放中圈，我和Kimi交叉集火领跑队，Flash侧翼收残抢首杀；转点全员进圈". So first 18s: don't prioritize owning hill; shoot enemies in/near hill from flank; deny leading team; after shift, enter and hold. Implement:
  - If tick < firstShift (1080? Actually nextShiftTick might be 1080) and hill has not shifted yet: tactical hill weight reduced maybe to 12 (instead of 34), and prefer flank position outside ring (radius 1.05-1.35) with LOS to hill/enemies, pickups. But if enemyHillScore > 0 and no ally contesting? Still need deny. Could enter if enemy team is owner and close to scoring, or if no enemy in hill and we can get free points.
  - However initial spawn may be near center; moving out to flank could delay. In 6v6 previous hillScore near 0, maybe because strictly avoiding. In 3v3v3v3, team needs points. Need more balanced: Enter hill when enemies are dead/not in hill, or when we are healthy and have ally support; otherwise take flank.
  - After first shift (tick >= firstShiftTick or memory has seen shift), "锁圈": prioritize hill strongly, enter with team.

But do we know firstShiftTick at start? nextShiftTick given. At tick 0, nextShiftTick likely 1080. We can set memory.earlyPhase = tick < 1080? More generally before first observed shift: if tick < nextShiftTick at start and hill at center. Since each subsequent shift resets. We can determine first match shift maybe `nextShiftTick` at tick 0; store initialShiftTick. Or simply tick < 1080 (18s at 60fps). But nextShiftTick frames; config hillShiftSec 18*60=1080. Use memory.firstShiftTick captured tick0. After that, aggressive hill.

- Map 0 十字要塞: cross-shaped walls, center maybe open? Need know grid. Not given; code builds. Map 1 brick maze, map 2 open, map 3 quadrants. Generic.

- 3v3v3v3 rules: team of 3, 4 teams. `allies` full visible. `enemies` all visible (vision 0). There are 9 enemies. `hill.teamScores` includes all teams. Need highest enemy score, and our team score. Also maybe team owner. hill.ownerTeam may be current exclusive owner. If ownerTeam is us, we want defend; if enemy, contest. If contested true, no one scoring; maybe we can hold flank or enter to maintain contest if enemy has numbers. Need avoid needless death.

- Team scoring: winner team reaches 100; if multiple alive / timeout, highest team score wins. We need our team to win, and personal contribution. Since team points matter; personal hill contribution gives +1/25 only if team gets rewards; but winning +8 huge. So team win priority. Our personal role: flank, first blood, assist hill. We should ensure we get at least some hill time/points to count as "有效贡献" (damage/kill/hill contribution). Damage alone gives effective contribution? "有有效伤害、击杀或个人占点贡献任一项才享团队奖励." So any damage counts for team reward. But personal raw points: kill +3, damage/100 +1, hill/25 +1. So damage and hill both. Our hill 0.1 gave no personal hill points; damage 132 gave 1.32; kills 3 gave 9; win 3*8? raw 27.32? Wait 3 wins +8=24, kills 9, damage 1.32, survival 3? No, "胜队有效贡献者记 1 胜并 +8 分，存活者再 +1 分", each match win +8, survival +1 if alive; 3 wins + 3 alive = 27; plus kills 9 -> 36, but rawPoints 27.32. Hmm maybe rawPoints only team? Let's not overanalyze. Points converted. But personal contribution matters.

- In 3v3v3v3, all teams 3; win gives +8. If we deal damage but team loses, get kill/damage points only. Better to help team win via hill.

Code architecture: Previous code is 1000 lines. We can modify or rewrite? Need deliver complete controller independent. We can base on previous, patch key elements. Must ensure no syntax errors. Need carefully edit code. We can produce full code copy with changes. Need not tools. Need write full code in final. We should keep robust and not over-engineer. Let's design changes systematically.

Main functions:
1. Parse state, terrain.
2. Compute threat traces, bullets danger.
3. Tactical scoring/candidate selection.
4. Pathfinding A*.
5. Navigation and stuck.
6. Evasion.
7. Aiming/fire.
8. Radio.

We need adjust for squad4 and lessons.

Let's inspect previous code for possible bugs:
- `enemies` includes all visible enemies; in squad4 all. hostile checks team.
- `me.rapid` type: state field rapid maybe boolean or numeric? In pickupValue, `if (typeof me.rapid === 'number') rem = me.rapid; else if (me.rapid) rem = 8;` likely okay if rapid is countdown or bool. `me.shield` similarly maybe number.
- `terrainSpeedAt` returns 0 at blocked/bounds; `simTank` uses `ss>0?ss:0.7`.
- `traceBullet` uses SIM_DT 0.0225 and SIM_N 40 => 0.9s lookahead, distance 324px + tank 2.36? Threat range 360*0.9+105*0.9+110=528.5. Good.
- Danger field only bullets and enemy aim rays; not enemy movement. Fine.
- `fastLos` for candidate LOS; pointBlocked at 10px steps can miss thin corners. Fine.
- Candidate generation: If hillActive, only candidates within hr+60. If enemies near hill, all candidates high danger; still chooses least bad. But if hp low, should generate retreat candidates outside hill too. Add candidate rings outside: radii 1.25, 1.55, maybe up to hr+220 when low HP / danger. Restrict current filter dCz > hr+60 return; remove or expand to hr+260 for retreat candidates. Use separate generation. Also if not hillActive add center.
- `tacticalScore`: hill weight +34 inside, low HP ×0.35; this encourages hill even low HP (34*.35=12) maybe still beats outside (0). In critical, hp 58 -> not low (0.72*34=24), then hp 16 (0.35*34=12), still inside. Should reduce low HP hill weight more (0.15) and add danger avoidance; also if surrounded, prefer escape.
- Candidate count: 4 radii*16 + center + upper + entry = 68. Fine. Add retreat ring maybe 24 more.
- Pickups scoring competes with hill. Good; for low hp, add strong bonus.
- Path pathfinding: hazard includes danger and enemies within 58 only, not LOS. For retreat, need path avoid enemies. Add enemy proximity 58 penalty maybe stronger and radius 120? Could make paths circuitous. Maybe hazard penalty enemies within 80 *0.1. But in hill, that might avoid contest. For low hp only? Pathfinding doesn't know mode; can add if hp low globally, more hazard from enemies. Use variable `retreatBias` maybe. Simpler: hazard enemy proximity within 70 penalty 0.12 (instead of 0.075) and use threat danger. Current danger field includes enemy turret fire lines, so path avoids open lines. Good.
- A* allows brick fallback; hazard includes danger. Fine.

New tactical priorities:
Let's define:
- `teamScore = hill.teamScores && hill.teamScores[me.team] || 0`
- `maxEnemyScore` as before.
- `targetScore = hill.targetScore || 100`
- `leaderScore = max enemy score`
- `hill.ownerTeam`
- count enemies inside hill `enemiesInHill`, alliesInHill; `enemyNearHill` etc.
- `shiftSoon = nextShiftTick !== null && ticksToShift > 0 && ticksToShift <= 180` (3 sec)
- `earlyPhase`: memory.firstShiftTick set at tick 0 to nextShiftTick; `tick < firstShiftTick - 120`? Let's use memory.firstShiftTick. But `plan()` called tick 0 when nextShiftTick available; set in reset? We can compute `if (memory.firstShiftTick === undefined && nextShiftTick !== null) memory.firstShiftTick = nextShiftTick;` in think after reset? At tick0, resetTransient sets said etc but not firstShiftTick; then set. If firstShiftTick undefined, set to nextShiftTick if > tick else tick + 1080? At tick0, nextShiftTick is 1080. Use `const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 60;` This means first 17s cautious. After first shift, aggressive. But if firstShiftTick is null/undefined, false. Capturing early: we may still enter if no enemy in hill and healthy. We can add conditions in tacticalScore:
  - Base hill weight: if earlyPhase, higher when inside is safe/free; otherwise low.
  - Compute `enemyInHillCount` and `threatNearHill`.
  - If earlyPhase:
    * If enemiesInHill === 0 && alliesInHill >=0 and hp > 60: hill weight 22 (free points), but caution if enemy near? Actually 9 enemies may be approaching; safe if no enemies within 250 of hill? Compute `enemiesNearHillCount` (d<hr+120).
    * If enemyInHill>0 or enemy owner: hill weight 10 outside, 20 inside? Need deny.
    * If enemyHillScore >= 60, increase to 28 inside (must stop).
  - After first shift: inside 40, near 20; if enemy near/owner contested, 44? Need enter even if dangerous unless low HP.
  - Low HP: if hp < 30, hill weight *0.1 if early/not necessary; if enemy near target 90, maybe still? Survival priority: hp<30 should retreat, hill weight very low unless our team within 10 of winning or enemy near 100 and no other ally can contest. But personal survival + team holding: if we leave hill, maybe team loses. Yet at 2 HP in critical, staying got killed and gave no value. Retreat. Use hp<32 => hill weight 0.12, hp<50 => 0.55, hp<65 => 0.85. Also if `alliesInHill >= 1` and hp < 45, stronger retreat (0.5 factor). If alliesInHill >=2 and hp<70, ×0.8 as before.
  - Danger penalty: current `s -= min(danger[idx],12)*0.55`, max ~6.6. If threat high, should heavily penalize when low HP. Use factor `dangerFactor = hp < 35 ? 0.95 : (hp < 55 ? 0.75 : 0.55)`, cap maybe 16. Also enemy proximity penalty stronger when low hp: near<130 -> (130-near)*0.22 currently max 28; that's strong already. In critical near ~36 => -20.7. Hill inside +34-? low hp 12 => net negative, but all candidates near enemies maybe. Need retreat candidates outside.
  - Enemy LOS penalty: if enemy near and turret toward candidate, add. For low HP increase.
  - Add "retreat mode": tactical scoring if `retreating` computed based on hp and nearby enemies: `closeEnemies = count enemies within 150? or 220`. If hp < 35 or (hp < 55 && closeEnemies >=2), then prefer candidates far from enemies and with no LOS, near health pickups. Add bonus for distance from nearest enemy: `near` already; when retreat, `s += Math.min(near, 280) * 0.08` and if losCount===0 +5; also penalize candidates toward enemy. This makes escape.
  - But path goal selection still only candidates within hr+...; add ring outside when retreating. We'll generate radii including 1.3,1.7 if retreating or low hp. And allow dCz up to hr*2.4 for retreat. Need ensure map bounds; addCand handles blocked and bounds. Candidate generation with ring radius 1.25/1.6 around hill could be enough to get away; but if enemies surround hill, outside ring 1.6 (147px) still within 150 of hill, maybe okay. Better generate candidates around me in 16 directions at distances 80/150? Tactical candidates around hill may be far. We can add radial candidates around `me.x, me.y` at 100/180/260 for retreat, with scoring; this can pick escape direction. Also pickups. `seen` dedup by tile. Add if retreating: for k 16, addCand(me.x+cos*110, me.y+sin*110), addCand(me.x+cos*210,...). But addCand currently rejects if hillActive and dCz > hr+60; modify filter: allow if retreating and dCz <= hr + 320; or no restriction if retreating? Could wander far; but retreat to safe distance okay; use hr+260. For non-retreat keep hr+60.
  - "retreating" flag computed before plan: `const hpRatio=hp/maxHp; const closeEnemies...; const retreating = hp <= 32 || (hp <= 50 && closeEnemies >= 2) || (hp <= 65 && closeEnemies >= 3);` Also if surrounded in critical (hp58 and 3 enemies within 60) -> retreating true, good. If hp16 -> true. Need count enemies only hostile within 170 maybe. In critical at 945 enemies at 58, 65.6 etc; close 3 maybe. Use 170.
  - If retreating, should still shoot? Yes if threat/close and ready, to defend/kill, but prioritize escape. Aim logic independent. Could fire while retreating if p good; fine.
  - If low hp, pickup scoring: heal value boosts; set pickup target distance limit larger. In plan, for low hp, allow heal up to 560 and dh < hr+420; score plus. Also when retreating and no heal, escape goal.

- Hill occupancy: The previous code's candidate inside uses center of tile; hill radius 92, tile centers. Inside threshold dH<hr-5. Good. For hill score contribution, need stand inside. Add bonus for being inside if team needs: `if hill.ownerTeam === me.team` maybe defend; if owner enemy, deny. But if team already has 2 allies inside, one should flank/cover; don't crowd. Current allies within 46 penalty; weak. Add: if alliesInHill >= 2 and we are outside and hp<70, prefer flank? But 3-person team, all 3 in hill can be fine, but splash? Bullets don't splash. Yet clustered targets easier. Add crowding penalty for candidate near allies (<55) stronger perhaps 0.2; and if alliesInHill >=2, reduce hill weight for us if outside (so we guard flank) but still stop enemy? Captain says "转点全员进圈" after shift. So all 3 in circle. Keep mild crowding.

- Our role "侧翼收割兼补点": before shift, flank; after shift,补点 (enter). We can program early phase: prefer positions on flank (`dH` around hr+60 to hr+120) with LOS to hill and enemies; after shift, hill priority. For "side翼收割", target enemies in hill with LOS from flank; aiming value already inHill +28. Position should have line of sight to hill but not be inside early. Tactical score can add `flankBonus`: if earlyPhase and candidate distance to hill between hr*0.6? Actually flank outside: dH between hr+40 and hr+120, and LOS to enemies in hill? We can compute `fastLos` at candidate? tacticalScore already counts LOS to enemies; `losCount == 1` bonus. Add early flank bonus if dH between hr+20 and hr+130 and not inside: +8, and inside penalty if enemiesInHill >=? Hmm.
  - Early phase: `if (earlyPhase && !inside && dH < hr+140) s += 6;` to stand just outside ring; if inside and enemyInHill>0 maybe low. But to contest, inside needed. Let's structure:
```
if (hillActive) {
  let hb;
  const inside = dH < hr - 5;
  if (inside) hb = 36; else if (dH < hr+20) hb = 20; else hb = Math.max(0, 26 - (dH-hr)*0.14);
  if (earlyPhase) {
    if (inside) {
      if (enemiesInHill === 0 && enemiesNearHill === 0 && (hill.ownerTeam===me.team || hp>60)) hb = 26;
      else if (maxEnemyScore >= 50) hb = 28;
      else if (hill.ownerTeam && hill.ownerTeam !== me.team) hb = 20;
      else hb = 8; // avoid early brawl
    } else {
      if (dH < hr + 150) hb += 7; // flank
      if (enemiesInHill > 0) hb += 4; // have LOS to hill
    }
  } else {
    hb = inside ? 40 : (dH < hr+20 ? 22 : Math.max(0, 28 - (dH-hr)*0.14));
    if (maxEnemyScore >= 60) hb += inside ? 8 : 3;
  }
  // low hp
  if (hp <= 32) hb *= 0.10; else if (hp < 50) hb *= 0.5; else if (hp < 65) hb *= 0.8;
  if (alliesInHill >= 2 && hp < 60) hb *= 0.85;
  if (retreating) hb *= 0.35; // strong escape
  s += hb;
  ...
}
```
But early inside free points: if enemiesNearHill===0 and enemiesInHill===0, hb 26; still might not enter if danger? no enemies near, fine. This lets capture early if free. If enemies in hill, hb 8 inside, outside flank 7+4=11, so stays flank. Good. If enemy near target score 50+, inside 28 to deny. At early 18s, enemy could reach 100 in 10s; maxEnemyScore >= 50 triggers deny. Good.
  - "ticksToShift <= 180": current `s -= max(0, dH - hr*0.45)*0.04` pulls toward center before shift. This is good "转点前 3 秒收位"; keep and strengthen: `if shiftSoon s -= max(0, dH - hr*0.5)*0.06`; after early? At first shift, 3 seconds before, team should move to new hill? New hill location unknown until shift? Hill.x/y updates at shift; can't predict. But "转点前 3 秒" means move toward current center? In previous code they moved toward center before shift (uncertain). Keep. But in 3v3v3v3, new hill maybe at other location; pre-shift gathering at center may expose. Yet captain says "转点前压侧翼，清场后补点"; "转点全员进圈". Since new position revealed at shift, waiting near current hill is reasonable but could be predictable. We can pre-shift prioritize staying alive near center outside? Hmm. Code can only react after shift; at shift plan forced if >10px. Good. Keep mild.
  - Candidate restriction: if hillActive and not retreating, currently only dCz <= hr+60. That means for early flank at hr+150 can't choose! Need expand candidate range to hr+170 (or +180) so flank positions available. But pathfinding to flank may take. Increase to hr+170. Generate radii: [0.28,0.58,0.84,1.02,1.25,1.5]? This adds candidates and flank. 6*16=96 + others; performance okay? Each tacticalScore calls fastLos for up to 9 enemies, circleBlocked 8 directions; 96*9 ~ 864 fastLos per plan every 8 frames; could be heavy but 16ms. Previous avg 1ms. 96 candidates maybe 2-3ms. Need be mindful. We can reduce angles to 12 for outer rings. Or keep 16 for inner 4, 12 for outer 2. Let's do:
    - inner radii [0.28,0.58,0.84,1.02] ×16 = 64
    - flank radii [1.28,1.55] ×12 = 24
    - if retreating, around me ×12 at 120 and 220 = 24
    Total ~114 worst. Could be okay but 9 enemies + 9 bullets? Let's estimate 114*9 fastLos*~25 pointBlocked = 25k operations, ~1-2ms JS. Fine. Could use 12 angles for all to reduce 68; but coverage. Keep.
  - `addCand` seen per tile; outer rings may hit same tile. okay.
  - Filter: `if (hillActive && dCz > hr + (retreating ? 320 : 180)) return;` But at map width 1120, hr 92; hr+180=272 from hill, covers much of center. Fine. For flank positions early, hr+150 inside filter.
  - What if hill is not active? fallback center.

- Enemy target selection value:
  - Current inHill +28, near +7, low hp, threat +10. Good. In 3v3v3v3, targeting enemy in hill to deny/clear is important. Add if hill.ownerTeam enemy? target in hill more valuable. Add +6 if enemy inHill and early? Not necessary.
  - "合火" team fire: focus lowest HP or most threatened enemy in hill; current value does. Could add bonus if enemy e is shooting at ally? Not known. Fine.
  - Add `e.hillScore`? Not needed.
  - Avoid shooting shielded targets? eShield >0 -6; shield blocks one shot, but still useful to break. Could if eShield>0 and ehp low, don't count as kill: kill condition eShield<=0. okay.
  - `value` for enemy at low HP in hill strong. Good.
- Aiming:
  - Improve hit rate: adjust lead. For moving targets, 0.85-0.96. If target in hill, likely moving; kLead 0.9. Maybe use recent velocity from state vx/vy. No history. Could use `e.vx/vy`. To avoid overshoot/under, use kLead 1.0 for t<0.5, 0.9 for longer. Previous 0.85 long. At long distance t 1s, spread 58*t² huge => p low. pMin 0.30 means t up to maybe 0.75. Let's set:
```
let kLead = t <= 0.3 ? 0.98 : t <= 0.55 ? 0.94 : 0.88;
```
and spread `55*t*t + (1-kLead)*lat*t + 10`. Similar.
  - Need moving target radius; targetR 18; spread reduction `targetR*0.5` 9.
  - pMin: normal 0.36, inHill close 0.24, threat close 0.22, kill 0.14, bank non-kill 0.5, kill 0.28. But if p formula overestimates hit probability (actual 25% while firing p≥0.30, maybe p estimates 0.35 but actual 25%). Raising to 0.36 should yield actual maybe 30%; target >35% maybe need 0.45. However in 3v3v3v3 more close combat; inHill <230 pMin .24 gives lower hit. We might accept ~30% but value damage. Previous shots 48, hits 12; 3 kills, damage 132. If pMin 0.38 normal, shots maybe 30, hits 11; damage similar but fewer wasted. User notes target >35% hit. We need aim improvement not just threshold. Could improve prediction: aim at target current position plus velocity * t * kLead; if target is close (<120px), t small, lead negligible, hit likely. Actual hit rate 25% because many long shots or target direction changes. Limit max range for normal to 520? Previous dist<640. In open sniper map, long shots wasted. At 360 bullet speed, 500px takes 1.39s; target can move 146px, unpredictable. Limit direct fire to t<1.35 (dist<~486) or pMin high long. For inHill/close, okay. Set clear condition `t > 0.02 && t < 1.45 && dist < 560`. pMin normal 0.38; long p low anyway.
  - Consider target acceleration: e.vx/vy maybe actual; no history. Could track memory target previous positions to estimate? State gives vx/vy; fine.
  - Shooting while retreating: If hp low, maybe still fire at chaser to kill/defend; pMin threat 0.22. Good.
  - Turret aim tolerance: 0.028-0.115 rad; at long dist 0.115 rad is 6.6°, huge at 500px ~57px, misses. That's a big issue! `tol = max(0.028, min(0.115, atan2(er*0.8, max(70,dist))))`. At dist 500, atan2(14.4,500)=0.0288, so tol ~0.029, fine. At dist 200, atan2(14.4,200)=0.072, allows 14px offset (within radius). At dist 70, min(0.115) => 0.115 rad ~8px, okay. Fine.
  - But turret turn rate 6.5 rad/s; tolerance 0.03 at dist; if aiming and target moves, maybe fires when turret close, okay. Could require tighter tolerance for low p: 0.75*tol. Not necessary.
  - Fire at brick when no target: current fires at brick if ready and tolerance 0.085. It may waste shots breaking bricks (not counted hitRate? shotsFired includes; brick shots miss hit rate). Previous bricksBroken 4, 48 shots; 4 shots wasted ~8% hit rate. Brick breaking may be necessary. But in 3v3v3v3, shooting bricks to path can be okay. To raise hit rate, only fire brick when need path through brick (currentBrick) or no target and enemy behind brick (findBrickAttack). Already. Could limit findBrickAttack if no enemies inHill? It checks inf.inHill or dist<=380. Fine. Keep but maybe p not counted. No change.
  - Avoid firing when no target and not brick: aim nearest but not fire. Good.
  - "blockedShotRatio 0" good.

- Evasion:
  - Current threat detection traces bullets; if min dist <190, threat; evalTrajectory margin 46, global 76; baseEv if clear<46 choose evade. In critical, two incoming bullets, it chose reverse etc. But still died likely because surrounded and low hp. With retreat mode, navigation heading escape; evasion uses candidate directions including full speed, may pick path through enemy fire? It evaluates bullet trajectories. It doesn't consider enemy chassis/firing lanes, only active bullets. In 3v3v3v3, more enemies; should include enemy aim lines in trajectory eval? Danger field used in tactical but not evade. Add enemy LOS as threat? Could simulate enemy bullets? Enemy cooldown/turret; if enemy turret aimed at us within 0.2 rad and cooldown low, imminent shot; treat as virtual bullet from enemy position along turret angle with bulletSpd, max 1 bounce? Hard. Simpler: in evalTrajectory, penalize trajectory points within 120px of enemies and in their turret line; but during hill fight may need approach. For evade choice when already threats, avoid enemies too. Add:
```
let enemyNearPen = 0;
for each hostile enemy within 160 of trajectory point: minDistE...
if minDistE < 90: sc -= (90-minDistE)*0.6;
if minDistE < 45: sc -= (45-minDistE)*1.5;
```
Also add `simTank` collision with enemies? Bullets don't collide with tanks? Tanks may collide with each other via separation? Not sure; `separation:0.56` maybe tanks push each other. Colliding with enemy could block; add collision avoidance? Path A* doesn't consider tanks. In critical, close enemy 36px; tank radius 18 each => overlap? Separation 0.56 likely pushes. We should avoid enemy body within 50. In navigation, tactical score penalizes near<130; okay. In evade, penalize near enemies. Also add `circleBlocked` only walls, not enemies.
  - Also threat from bullets: `damage` is b.damage; current b.damage already current damage maybe doubled on bounce? Use. Good.
  - ThreatRange includes 110 extra. Good.
  - Multiple bullets: eval uses margin 46 per threat; if any <44 big penalty. Good.
  - Evasion might choose full speed into wall detection wallAt; good. But `simTank` uses circleBlocked with tankR-1.2; good.
  - Stuck: When unstick active, currently always overrides evasion. Maybe if threats and unstick, still should evade? unstick rarely. Could allow evade override if threats and unstick? Current evade calculation `baseTr` if unstick -> stand; it may choose evade and override unstick, and `memory.unstickUntil` still active next frame. Could be okay. But if trapped against wall, evade may choose blocked directions; simTank penalizes wall; best may be stand (no wall) rather than reverse; then evade take condition? `navClear` maybe base clear <38, best clear > navClear+1.5, take; if all have wall maybe best stand; could stop. In critical not wall. Fine.
  - Retreat: If retreating, navigation goal is escape. Evasion should maybe prioritize bullets, okay. Could bias evasion candidate scoring toward away from enemies when hp low. `evalTrajectory` gets no mode; add global `retreating` penalty for enemy proximity as above, more when low hp.
  - Add "don't move into enemy line" during navigation: tactical handles; path hazard includes danger from enemy bullets only, not aim lines (danger includes enemy turret rays 360px). Yes addDanger for enemies turret angle 0.42... so path avoids. Good.
  - Maybe add enemy body avoidance in path hazard within 70 instead of 58: `if d2 < 70*70 h += (70-d)*0.08`; and if retreating within 140. But changing globally may keep from hill. Use dynamic: `const er = retreating ? 120 : 62; h += ...` maybe.
  - Also add avoid path through hill center when early? Path hazard not; tactical goal handles.

- Stuck detection: moved measured from prev frame; if move mag 0.42 while turning, displacement may be low? Tank speed 105*0.42=44 px/s -> 0.73 px/frame, >0.22. If turning, still moves. threshold 0.22 means stuck only when blocked. 9 frames ~0.15s. Good. Critical commands move 0.42 and -.72 etc, actual positions change ~? It was moving but jerkily, not stuck. Fine. However oscillation between move 1 and -1 due evade and unstick? Not stuck. Could add hysteresis in evade: memory.evadeHeading bonus 3.0 already. Fine.

- Path planning frequency: every 8 frames (0.133s). Good. With more candidates maybe cost; check avgMs <16ms. Could raise interval to 10 frames to save CPU, but hill shifts and danger change; 8 fine. Maybe performance 9 enemies and 18 bullets; threats trace all bullets within range; each bullet 40 steps; could be 18*40, fine. Candidate scoring 100*9 fastLos; okay. `traceBullet` for each bullet in range 18*40*... fine. A* 504 nodes. Likely <5ms. avg previous 1ms. Good.

- Rules version and reset: keep. We might add memory.firstShiftTick reset. At resetTransient set firstShiftTick undefined; then after reset, if undefined and nextShiftTick !== null set. Need be careful `resetTransient` called when map/rules change; then set. At tick0, before plan. Let's add.

- Radio:
Captain says codes: 合火, 锁圈, 退换, 观虎. Need full text <=24 chars. Existing first say tick1 "三席封上口..." specific previous blue 6v6; update to green squad "侧翼就位，先控道具，合火低血" maybe 16 chars. Chinese char count 24. "侧翼就位，观虎收利，合火低血" 15. We should not reveal private chat; these are our own radio, okay. Use codes:
  - tick 1: "侧翼就位，观虎控道具，合火低血" (maybe 16). Memory.said.
  - shift <=180: "锁圈 转点强占，侧翼先清" (12)
  - low HP and retreat: "退换 我残血撤，补点靠圈" (12)
  - enemy near target: "合火 集火圈内低血" (10)
  - outnumbered/retreat: "观虎 避战收利，等转点" (12)
Need throttle 180 frames (3 sec), priority. Existing lastSayTick set for first/shift? In code first say sets lastSayTick? Actually if say then memory.lastSayTick = tick at end. Good.
  - Avoid saying more than 24 chars; slice.
  - "顶" and "断" from previous aren't in new captain codes. Could still use but new plan says codes. Use new codes; maybe "断" not needed. Captain's decision：暗号：“合火”=集火前排，“锁圈”=转点强占，“退换”=残血换防，“观虎”=避战收利。Implement these.

- First say tick1: "侧翼就位，观虎控道具，合火低血" (17 chars). Fine.
- Shift call when `ticksToShift<=180 && nextShiftTick !== null` and not said. Note at tick 0 nextShiftTick=1080, ticksToShift=1080 >180. Good. At tick 900 say. If hill shifts, nextShiftTick updates; memory.saidShift set old; new shift triggers later. Good.
- Low hp say if hp<34 and retreating. "退换 我残血撤，高血补点".
- If enemyHillScore >=60 and not owner? "合火 先停分再清圈". Maybe prioritize shift. Ensure only one say.
- If earlyPhase and hp high and enemiesInHill>=2? "观虎 避战收利" maybe. But only after canSay and if no higher. Could say when retreating due outnumbered.
- Need not spam. lastSayTick condition checked first for fallback; first/shift bypass canSay but only once per shift. Good.

- Tactical teamScore: `hill.teamScores` might have team keys; our team value; `maxEnemyScore`. If all 0, max 0. `enemyHillScore` variable currently max enemy; can rename but keep. Add `myTeamScore`.
- `hill.contested` boolean. If contested, no score; maybe if our team is contesting/denying enemy leader, staying in circle valuable even if not scoring? Yes to keep enemy from scoring. If enemyHillScore >=50 and hill.ownerTeam is enemy, contesting stops their score; entering helps. If contested but our team not in circle? hill.contested likely true if multiple teams in circle including enemy and someone else; if enemy in circle with another team, enemy already stopped; we can flank. But if ownerTeam enemy and not contested, entering is important. So use `hill.ownerTeam !== me.team` and `maxEnemyScore` high.
  - If our team owner and not contested, we score while inside; stay.
  - If our team owner and contested by enemy, need stay to contest? If contested, no one scores; maybe clear enemies. We should fight enemy in circle.
  - If our team leading near target, defense: stay in hill / prevent enemy contest. Add if myTeamScore >= target-25 and hill.ownerTeam===me.team: inside bonus +6. If myTeamScore >= target-15 and owner us: even low HP? Hold? But survival vs win; if we are inside and own, leaving could let enemy take. Yet if low HP, maybe ally holds. Add mild.
- Early phase detection: `firstShiftTick`. But in 4 matches, first shift tick likely 1080. What if nextShiftTick is e.g. 0? At tick0 before shift? Use if nextShiftTick > tick then set; else null. If null, earlyPhase false. Good.
- `nextShiftTick` after shift is next; earlyPhase uses firstShiftTick stored. Fine.
- New behavior after first shift: aggressive. But in 90s, shifts every 18s; after first shift, all team enters new hill. Good.

- Candidate scoring around hill only may fail if hill center tile blocked (map structures)? Hill radius 92 and center might be steel? In map "十字要塞" center maybe steel? The rules say hill center at center; map could have walls at center? If center blocked, candidates around find walkable; addCand relocates blocked tile to nearest walkable within 3 cells, potentially not truly inside. Previous worked (some hillScore). For squad4 okay.
- Candidate generation with `addCand` relocation: if blocked, finds nearest within 3 cells. For outer ring, might relocate into wall. Fine.
- `seen` per tile and addCand uses tile center, so scoring ignores exact position within tile. Hill radius 92, tile 40; tile centers 20. Near boundary inside threshold hr-5=87; a tile center at 90 outside. Actual tank could stand at edge and count; but okay. Could add candidates at non-center points? addCand snaps to tile center. This limits precision near hill edge by 20px. For hill points, candidates at radius 0.84*92=77.3 -> tile centers maybe 80; inside. Fine. For pickups handled separately.
- To increase hill occupancy, add candidate at exact hill center if tile walkable; addCand snaps to tile center. okay.
- `alliesInHill` counts ally within hr-2. Good.
- `enemiesInHill` need compute before plan each frame; use current enemies. Add variables purposefully.

Let's define in think after hill variables:
```
const targetScore = (hill.targetScore !== undefined) ? hill.targetScore : 100;
let myTeamScore = 0;
if (hill.teamScores && me.team in) myTeamScore = hill.teamScores[me.team] || 0;
let enemyHillScore = 0; ... max
let enemiesInHill = 0, enemiesNearHill = 0;
for enemies hostile (need hostile function defined later; hostile is function declaration hoisted? function hostile defined below; yes function declaration hoisted within think, so can call before? `hostile` is a function declaration inside think; hoisted. Enemies defined before? We define enemies before hill? In previous code, hill parsed before enemies. We can compute after enemies variable definition and hostile function. We'll place after `const n`. Let's compute there.
```
But `hostile` function defined after n; hoisted. Good.
```
let enemiesInHill = 0, enemiesNearHill = 0;
for (...) { if (!hostile(e)) continue; const d=Math.hypot(e.x-hx,e.y-hy); if (d<hr+4) enemiesInHill++; if (d<hr+120) enemiesNearHill++; }
```
- `closeEnemies` within 170 for retreat:
```
let closeEnemies=0; for hostile e if dist<170 closeEnemies++;
const retreating = hp <= 32 || (hp <= 52 && closeEnemies >= 2) || (hp <= 68 && closeEnemies >= 3) || (hp <= 45 && enemiesInHill >= 1 && alliesInHill...?);
```
At critical hp58 closeEnemies 3 => retreating true. Good. At hp16 true. At hp70 with 3 close maybe not; if hp<=70 and close>=4? 3v3v3v3 maybe. Add `(hp <= 72 && closeEnemies >= 4)`.
  - But if retreating while team near winning, maybe still. Survival: retreat to heal/regroup. Good.
  - Also if shield >0, effective HP; ignore slight. Use `effectiveHp = hp + (me.shield?14:0)` maybe.
- `earlyPhase`: after `firstShiftTick` set.
```
if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) memory.firstShiftTick = nextShiftTick;
const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 30;
```
But resetTransient called tick0, then memory.firstShiftTick undefined, set 1080. Good. If tick 0 nextShiftTick null, never early. Fine. `-30` (0.5s before shift) ends early.
- `firstShiftTick` must be reset when new match/map; resetTransient should set undefined. Add.

TacticalScore modifications detailed:
```
function tacticalScore(px, py, idx, prevTac) {
  const dSelf = Math.hypot(px-me.x, py-me.y);
  let s = -dSelf * 0.02;
  const dH = Math.hypot(px-hx, py-hy);
  const inside = dH < hr - 5;
  if (hillActive) {
    let hb;
    if (inside) hb = 38;
    else if (dH < hr + 18) hb = 20;
    else hb = Math.max(0, 26 - (dH - hr) * 0.14);
    if (earlyPhase) {
      if (inside) {
        if (enemiesInHill === 0 && enemiesNearHill === 0) hb = 26;
        else if (maxEnemyScore >= 45) hb = 28;
        else if (hill.ownerTeam === me.team && !hill.contested) hb = 22;
        else hb = 9;
      } else {
        if (dH < hr + 155) hb += 8; // flank
        if (enemiesInHill > 0) hb += 4;
        if (enemiesInHill === 0 && enemiesNearHill === 0) hb += 0; 
      }
    } else {
      if (inside) hb = 42;
      if (maxEnemyScore >= 60) hb += inside ? 8 : 3;
      if (myTeamScore >= targetScore - 20 && hill.ownerTeam === me.team && !hill.contested) hb += inside ? 6 : 0;
    }
    // low hp / retreat
    if (hp <= 32) hb *= 0.08;
    else if (hp < 48) hb *= 0.45;
    else if (hp < 64) hb *= 0.8;
    if (retreating) hb *= 0.35;
    if (alliesInHill >= 2 && hp < 62) hb *= 0.85;
    if (enemyHillScore >= 75 && !earlyPhase) hb += inside ? 8 : 2;
    s += hb;
    if (ticksToShift <= 180 && ticksToShift > 0) {
      s -= Math.max(0, dH - hr * 0.45) * 0.055;
    }
  }
  ...
```
Wait inside base 42 for all, but in early only inside override sets 9/26 etc. Good. `hb` for outside early base 20 near/26 far plus flank; so flank could be 28-34, inside 9 -> stays out. Good. When no enemies near, inside 26, flank outside up to 26-? Let's compute outside at dH=hr+60: hb = 26-60*.14=17.6 +8 +0 =25.6, inside 26; roughly tie. Maybe free hill should be chosen more: inside 30 when free. Set 30. Then inside wins slightly. Use 30.
  - `earlyPhase` and enemyHillScore high 45: inside 28, outside flank ~25.6; inside slightly. Good.
  - But when early and enemy in hill but score low, inside 9, outside flank 25.6+4=29.6 -> flank. Great.
  - After shift: inside 42; outside at hr+60=26-8.4=17.6; strong. Good.
- Add for retreating:
```
if (retreating) {
  // nearest enemy distance
  ... near computed later; but after loop compute:
  s += Math.min(near, 300) * 0.06;
  if (losCount === 0) s += 4.5; else if (losCount >= 2) s -= 4;
}
```
But `near`, `losCount` computed after. Add at end before prevTac.
  - Also danger factor: `const dFac = retreating ? 0.95 : (hp < 55 ? 0.75 : 0.55); s -= Math.min(danger[idx]||0, 16) * dFac;`
  - Current cap 12; raise 16 for retreat. Good.
  - Enemy proximity: if near<130: `s -= (130-near) * (retreating ? 0.35 : 0.22);` This makes retreat strongly seek far.
  - LOS penalty: `if (retreating) losPen *= 1.4` maybe. But losCount==0 bonus +4.5; losCount>=2 -4. Good.
  - Crowd penalty from enemies <240: `crowdPen += (240-d)* (retreating ? 0.035 : 0.02)`; stronger.
  - `if (near > 300) s += min(2, ...)`; for retreat maybe min(4, (near-180)*0.02) to seek far. Could add after.
  - Candidate "upper bias" `s -= dUp*0.055` pulls to upper flank always; in squad4 map maybe not ideal. Previous notes guessed upper bias maybe bad in open. Remove or reduce to 0.015? It was used to avoid center. Captain says side翼; but fixed upper (north) bias may cluster green team and ignore south. Better remove upper bias or make small 0.02. The code adds upper candidate anyway. I'd remove `dUp` penalty or reduce to 0.02. In early flank, which side? Could use current position side relative hill to spread: maintain flank side. We can add mild bonus to same side (angle around hill) to avoid running across hill. But not necessary. Remove upper bias to be symmetric and let danger/enemy LOS decide. Keep candidate at hy-hr*0.55? Could keep both; addCand center and maybe four cardinal flank points? Candidate rings cover. Set upper bias 0.015 maybe minimal. I'll remove entirely or 0.02.
  - `if (prevTac) +2.0 if dprev<70` hysteresis; good.
  - `open` penalty for walls: if open<3, -3.2 each; good avoids corners. In hill, might avoid wall-adjacent safe spots. Fine.
  - `allies` crowding <46 -0.12; with 2 allies maybe; raise to 0.16. not huge.
  - Add health pickup attraction? Pickups handled separately. For retreating without heal, escape scoring handles.
- Candidate generation:
```
if (hillActive) {
  const radii=[0.28,0.58,0.84,1.02];
  for ... 16
  const flankR=[1.28,1.55];
  for ... 12
  addCand(hx, hy); addCand(hx, hy-hr*0.55);
  if outside add entry point
  if (retreating) {
    for k 0..11:
      addCand(me.x+cos*120, me.y+sin*120);
      addCand(me.x+cos*220, me.y+sin*220);
  }
} else { addCand(hx,hy); }
```
Filter inside addCand:
```
if (hillActive) {
  const dCz=Math.hypot(cx-hx,cy-hy);
  const maxD = retreating ? hr + 320 : hr + 180;
  if (dCz > maxD) return;
}
```
But early flank at 155 okay. If map bounds, fine.
  - Add if not hillActive and retreating? We can add radial around me too if retreating, plus center. HillActive likely true in squad4. Fine.

Pickup scoring:
- `pickupValue`: heal missing 0.85 + hp<50 +14; good. Shield 22, rapid 18.
- In plan:
```
const maxEd = (p.type==='heal' && hp<45) ? 560 : 420; // current 380
```
- `maxDh`: currently heal<45 hr+260 else hr+130; for retreating heal allow hr+420. For other pickups in early maybe hr+160. Adjust.
- `pickupScore`: score = val*1.15 - dist*0.03; hill penalty `max(0,dh-hr)*0.09`; if retreating and p.type==='heal' add +18; danger penalty 0.6; enemy min distance <80 -18, <150 -7. For heal low hp maybe risk? If hp low, health critical; still avoid enemy. Add `if (p.type==='heal' && hp<45) s += 14;` current +10; and if retreating +10. Make +20 for hp<45. Shield at hp low maybe also; no.
  - If heal exists and hp low, should strongly route. val ~40*.85=34+14=48; *1.15=55; dist penalty maybe 10; hill penalty if outside 20 => 25; still good compared tactical. Add +20 => 45. Good.
  - If retreating and heal is far behind enemy, minE penalty; okay.
- Pickups route stopD 22; pickup radius tankR+12=30; stopD 22 means center 22 away, within 30. Good.

Retreat goal if no pickup: radial candidates and scoring; okay. But pathfinding from current position to radial candidate outside may route through enemies (hazard). Good.

Pathfinding hazard with enemies: dynamic radius:
```
const avoidR = retreating ? 90 : 58;
for enemies if d2 < avoidR^2 h += (avoidR - d)* (retreating ? 0.12 : 0.075);
```
Careful if retreating and no alternative, hud. Fine.
- A* brick fallback: if `allowBrick` path through brick, hazard etc. For retreating, breaking brick maybe slow; still fallback.
- `smoothPath` clearR tankR-1.5 =16.5; good.

Navigation:
- Stop distance for tactical goal? navDist <2 stop; if goal tile center, can jitter. Usually path last node within 8 -> stop. At hill, if goal center, moving into circle and stopping; good. But if target within circle but path index? Good.
- For pickups, manual stopD; current code sets navDist=0 when close. Good.
- If goal is tactical and near, path length short; navDesired to node; stop at 2. Fine.
- Retreat: maybe no stop.
- Turn control: nd*3.2; mag based on angle diff. Tank turn rate 3.8 rad/s, turning in place? move still nonzero while turning; might arc, useful. Low speed while big turn 0.42. Good.
- Potential issue when `navDist=0` and unstick? no.

Evasion modifications:
- Add enemy proximity penalty in evalTrajectory:
```
let minEnemy = 1e9;
for enemies hostile:
  for i=0..SIM_N step2 maybe:
    d = hypot(tr.xs[i]-e.x, tr.ys[i]-e.y)
    if d<minEnemy minEnemy=d;
if (minEnemy < 80) sc -= (80-minEnemy) * (retreating ? 0.9 : 0.45);
if (minEnemy < 42) sc -= (42-minEnemy) * 1.5;
```
But evaluating all 9 enemies * 40 steps * up to 34 candidates = 12k point distances per frame when threats; okay. Could compute min over trajectory vs enemy current positions (enemies move). That's fine. More accurate: enemy may move; but current.
- What about enemy aim lines? Add virtual threats? We could add enemy aim ray to danger only (tactical/path), not evade. If enemy turret aimed at me and ready, could add. Let's think: In critical, 3 enemies near (36-65px) all likely firing; active bullets only 2. If we add virtual bullets from enemies whose turret points at us within 0.25 rad and cooldown <=0.15, threat detection could improve avoidance. We can create pseudo-threat trajectory from enemy position along turret angle with bulletSpd, maxBounces? Straight. But if wall immediately, trace handles bounce if wall steel? traceBullet uses map; enemy bullet can bounce. Use b object with x:e.x, y:e.y, vx:cos*bulletSpd, vy:sin*bulletSpd, maxBounces:maxBounces, bounces:0, damage:baseDamage. But only if enemy is aimed at me (angle diff to me <0.15) and cooldown near 0. That predicts current shot. Could add to threats if min distance to me <190. This is valuable for dodging before shot. However enemy turret may change before firing; still early dodge. And extra threats increase evasion. Need ensure no false too much: `e.turretAngle` known, cooldown. We can add in loop after bullets:
```
for enemies:
 if !hostile continue
 const et=e.turretAngle??e.angle;
 const aimDiff=Math.abs(_normAng(et - Math.atan2(me.y-e.y, me.x-e.x)));
 if (aimDiff<0.16 && e.cooldown!==undefined && e.cooldown<=0.12) {
   // only if line not blocked? traceBullet; 
   const pb = {x:e.x,y:e.y,vx:Math.cos(et)*bulletSpd*1.05? ...}
 }
```
Bullet spawn muzzle offset ~tank radius? Bullet starts at muzzle maybe e.x + cos* etc. Use enemy x,y; trace first step moves 8px; okay. If wall immediately, absorbed/reflect. `maxBounces:maxBounces`. Check min dist <190. Add. This could help pre-dodge. But `traceBullet` uses b.maxBounces - b.bounces; dummy has. Damage baseDamage. Add only if `e.cooldown <= 0.1`; cooldown counts down; if 0 ready. Good. Note if enemy is firing now, active bullet also appears maybe duplicate; harmless. Use pseudo object tag to maybe avoid duplicate? fine.
- Bullet threat detection: `b.owner === me.id` skip; team skip. If friendlyFire false. Good.
- Threat range uses 110; pseudo within range.
- `threats` min distance <190; okay.
- Add `danger` for pseudo? Threats used in danger loop; yes pseudo included. Good. We push pseudo into threats after trace.
- Evasion base: if threats.length>0 and baseEv.clear<46; if threshold 46. With more threats, good.
- `evalTrajectory`: margin 46; minGlobal initial 76; global penalty; if minGlobal <44 penalties. Good.
- Need avoid reversing into wall; simTank wall penalty; good.
- Add inertia? evade chooses full speed; if heading changes 180°, tank must turn with turn rate; during turning moves forward (sign) and arcs, simulation accounts. It may choose reverse quickly. Good.

Retreat mode and evade interaction: In critical, retreating heading away; evasion may still pick best. With pseudo bullets and enemy proximity, should choose away from 3 enemies. But can be surrounded; chooses gap. Could also allow low HP "emergency dash" to steal heal. Pickups goal handles.

Damage/death: Low HP should not stop firing completely; but maybe when retreating, fire only if target p high (>=0.35?) or kill. Current pMin threat 0.22 / inside 0.24 might fire while fleeing; shooting doesn't slow movement, only recoil? recoil 0.14s? Recoil could reduce accuracy, not movement. It's okay to shoot; but can cause tunnel? no. However turret aiming independent, chassis moves. Fine. Could set if retreating and best.p<0.32 and !kill then no fire? But damage helps defend. Keep.

Hill point: We need ensure at least some hill points. Maybe after shift aggressive, hp healthy, enemyHillScore high. The code's hill weight after shift 42. Danger penalties: in hill with 3 enemies near, near penalty at 80 => (50)*0.22=-11, danger maybe -5, crowdPen multiple 0.02* up to 6 -> -5, LOS penalties -? open - maybe, hill +42-21 =21 still positive vs flank outside 0-? flank has no hill, near enemies maybe 120 => -2, LOS to 2 enemies -?; so inside might still win. Good. Low hp reduction prevents. Early inside 9 with enemies -> loses to flank. After shift enters. Good.
- What if team held hill and our team already high score, enemy owner? still enter. Good.
- If hill shift happens while we are low HP, earlyPhase false (aggressive) but retreating reduces; will escape/heal then enter. Good.

Potential problem: `retreating` computed before `alliesInHill` and `enemiesInHill`. We compute enemiesInHill after enemies definition. `alliesInHill` computed in plan; for retreating use closeEnemies only. Fine.
- `retreating` should maybe be updated in plan using allies; no need.
- `hp` may be undefined; we have hp set earlier.

Points and role: We should mention in review actual stats: 25% hit (12/48), damage 132, hill 0.1 / 3.9s contested, died at frame 1086 map2 after 58→16→2 over ~1.5s? Let's calculate: tick945 hp58, tick975 incoming two, tick990 hp16; tick1020 incoming, tick1035 hp2; tick1086 dead. From 945 to 1086 = 141 frames = 2.35s; from hp16 at 990 to dead 1086 = 1.6s. Use actual. At 975 two incoming; 990 hp16 (58-42=16, 3 hits maybe? two listed 14 each=28, 58-28=30, but hp16 maybe other bullet not listed at 975? anyway). At 1020 incoming, 1035 hp2, 1086 dead. We can say hp58→16→2→0 over 141 frames (2.35 s), three enemies within 36–66px, still oscillating move ±1 and fired at 1080; evasion chose directions but no retreat/health route. Also hill 0.1 points; 3地图 wins but no hill contribution; need fix. Our kills 3, damage 132, hit 25% (12/48), shots 48. In map 4 4-quadrant we got 2 kills, 18 damage, 0 hill; died? survived 1866 but no hill. In map2 died. Good.

"上回猜错就认，没把握的留作猜想": mention we guessed pMin 0.30 and hill weight 34 would be enough; actual hill 0.1, hit 25%, so wrong. Note low HP escape was insufficient. What to verify next: hillScore/hillSec, deaths/low-hp survival, hit rate, damage, teamScores, avgMs. Round 6 first actual combat; this is pre-match review? They say "第 5 轮 · 战术复盘" and next round 6 terminal. We did not yet play round 6; so "第一轮还没交手" isn't relevant—round 5 happened. We have round 5 stats. The instruction says "第一轮还没交手，写清准备怎么打、打完看什么" generic; here round 6 upcoming. We should write "这版要改什么、为什么、下场怎么验证". Good.

Need "## 战术笔记" full notes.md. The previous notes are provided; we should output updated full notes, incorporating round 6 plan and changes. Full notes must be complete (not just diff). We can write concise bullet list. Include round 5 stats and round 6 environment, roles/codes, code changes, retained, guesses, verification. Must be in response. "需要更新私有备忘时写「## 战术笔记」全文。" We'll provide full updated notes. Need not use tools. Good.

"## 赛后发言" one-two sentences, can leave blank. Since round 6 hasn't happened, it's pre-round? They ask "赛后发言 发到休息室" but this is review before next round; previous rounds have after-game. We can write a short callout to opponents, maybe "上轮占点0.1认了，这轮侧翼先收、转点锁圈，绿队三席把圈站住。" Or "上轮卡墙和残血白给都认，这轮不追人头，先停分再收残；绿队三人组，圈里见。" Max? The say field each radio max 24 chars, but 赛后发言 maybe also should be one-two sentences; not necessarily 24? It says "「## 赛后发言」发到休息室，车载无线电 say 会飘在炮塔上，每次最多 24 字。" It may imply say max 24 per radio; 赛后发言 maybe use same short? We'll keep each sentence under 24 Chinese chars maybe. "上轮占点0.1、残血白给认了；这轮先停分再收残，绿队三席圈里见。" Count ~30. To be safe make <=24? "上轮占点0.1认了，这轮先停分再收残，圈里见。" ~22. Good.

Now code. Need produce complete controller. Could rewrite from previous with modifications; must ensure no syntax errors. Let's plan exact code changes.

I will write full code carefully. Start with helper functions same. Then think.

Detailed code draft:

```
function _clamp(v,a,b){...}
function _normAng(a){...}

function think(state, memory) {
  if (!memory || typeof memory !== 'object') memory = {};
  const me = state && state.self;
  if (!me) return { move:0, turn:0, aimAngle:0, fire:false };
  ...
```
Same variable parsing.

Add `const targetScore = ...`, `let myTeamScore = 0;`, `let enemyHillScore = 0;`.
Be careful hill.ownerTeam string; `me.team` maybe string.

After `const n = rows*cols;` and hostile function, compute:
```
let enemiesInHill = 0, enemiesNearHill = 0, closeEnemies = 0;
for (let i=0;i<enemies.length;i++){
  const e=enemies[i]; if(!hostile(e)) continue;
  const d=Math.hypot(e.x-hx,e.y-hy);
  if (d<hr+4) enemiesInHill++;
  if (d<hr+125) enemiesNearHill++;
  if (Math.hypot(e.x-me.x,e.y-me.y)<170) closeEnemies++;
}
const retreating = hp <= 32 || (hp <= 52 && closeEnemies >= 2) || (hp <= 68 && closeEnemies >= 3) || (hp <= 74 && closeEnemies >= 4);
```
Should include shield in hp? maybe `const effHp = hp + ((me.shield||0)>0 ? 12:0);` But me.shield could be boolean or count; if >0. Use hp only. Fine.
`earlyPhase` after reset block:
We need nextShiftTick defined before reset? It's defined before enemies and reset. Yes. `memory.firstShiftTick` set after reset calls:
```
if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) memory.firstShiftTick = nextShiftTick;
const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 30;
```
But resetTransient sets firstShiftTick = undefined. Good. What if tick0 and nextShiftTick = 0? unlikely; early false.
Note resetTransient called at tick0; then set firstShiftTick. On rulesVersion change mid-match, reset and set firstShiftTick to current nextShiftTick; then earlyPhase for remaining pre-shift; acceptable. Could preserve firstShiftTick across rules change? reset clears; if mid-match around 500, nextShiftTick 1080 still >tick so early true until 1080. okay.
Add `memory.firstShiftTick = undefined;` in resetTransient.

Terrain build same.

TacticalScore: define function inside think before plan. Variables enemiesInHill etc in closure. Need `retreating`, `earlyPhase`, `myTeamScore`, `targetScore`. Good.

Write:
```
  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.02;
    const dH = Math.hypot(px - hx, py - hy);
    const inside = dH < hr - 5;
    if (hillActive) {
      let hb;
      if (inside) hb = 40;
      else if (dH < hr + 18) hb = 20;
      else hb = Math.max(0, 26 - (dH - hr) * 0.14);
      if (earlyPhase) {
        if (inside) {
          if (enemiesInHill === 0 && enemiesNearHill === 0) hb = 30;
          else if (enemyHillScore >= 45) hb = 28;
          else if (hill.ownerTeam === me.team && !hill.contested) hb = 22;
          else hb = 9;
        } else {
          if (dH < hr + 155) hb += 8;
          if (enemiesInHill > 0) hb += 4;
        }
      } else {
        if (inside) hb = 42;
        if (enemyHillScore >= 60) hb += inside ? 8 : 3;
        if (myTeamScore >= targetScore - 20 && hill.ownerTeam === me.team && !hill.contested) {
          hb += inside ? 6 : 0;
        }
      }
      if (hp <= 32) hb *= 0.08;
      else if (hp < 48) hb *= 0.45;
      else if (hp < 64) hb *= 0.8;
      if (retreating) hb *= 0.35;
      if (alliesInHill >= 2 && hp < 62) hb *= 0.85;
      if (enemyHillScore >= 75 && !earlyPhase && inside) hb += 8;
      s += hb;
      if (ticksToShift <= 180 && ticksToShift > 0) {
        s -= Math.max(0, dH - hr * 0.45) * 0.055;
      }
    }
    ...
```
Wait if earlyPhase inside free hb=30, then low hp multipliers; okay. If earlyPhase inside enemy near and score low hb=9; then `enemyHillScore >=75 && !earlyPhase` false. Good. After shift inside 42 + enemy>=75 +8 =50. Good.

Remove upper bias or set:
```
    // mild flank preference, no fixed north bias
    // (remove dUp)
```
Candidate generation still add `hx, hy - hr*0.55`? Could keep; no bias so candidate may or may not win; redundant with ring at 0.58*hr=53, upper y=hy-50.6, close. Remove that addCand maybe. Keep center. Entry point if outside. Rings cover. Add four diagonal? rings cover. Let's simplify:
```
addCand(hx, hy);
if (Math.hypot(me.x - hx, me.y - hy) > hr) { entry }
```
Fine.

Mud/boost same.
Danger:
```
const dFac = retreating ? 0.95 : (hp < 55 ? 0.75 : 0.55);
s -= Math.min(danger[idx] || 0, 16) * dFac;
```
Enemy loop:
```
    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (...) {
...
      if (d < near) near = d;
      if (d < 260) crowdPen += (260 - d) * (retreating ? 0.032 : 0.02);
      if (d < 430) {
        if (fastLos(...)) {
          losCount++;
          if (d < 260) losPen += (260 - d) * (retreating ? 0.016 : 0.012);
          const et=...
          if (Math.abs(_normAng(et - toCand)) < 0.3) losPen += 2.4;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 130) s -= (130 - near) * (retreating ? 0.38 : 0.22);
    else if (near > 300) s += Math.min(2, (near - 300) * 0.012);
    if (retreating) {
      if (near > 180) s += Math.min(4, (near - 180) * 0.018);
      if (losCount === 0) s += 4.5;
      else if (losCount >= 2) s -= 5;
    }
    if (losCount === 0) s += 1.5;
    else if (losCount === 1) s += 0.9;
    else if (losCount >= 3) s -= (losCount - 2) * 1.2;
```
Note if retreating, both +4.5 and +1.5, good. `losPen` with 260; okay.
allies:
```
if (da < 50) s -= (50-da)*0.16;
```
open penalty same maybe -3.5. Good.
Prev +2.

Pickup score:
```
function pickupScore(p, val, dist, idx, dh) {
  let s = val * 1.15 - dist * 0.03;
  if (hillActive) s -= Math.max(0, dh - hr) * 0.09;
  s -= Math.min(danger[idx] || 0, 16) * 0.6;
...
  if (p.type === 'heal' && hp < 50) s += 16;
  if (retreating && p.type === 'heal') s += 12;
  return s;
}
```
If p.type heal and hp<50 total +28? 16+12=28; good. Dist maybe 500 -> -15; hill outside 200 -> -18; val 48*1.15=55; +28 => 50; still competitive. If enemies near -18; maybe. Good.
`pickupValue` maybe increase heal low hp? It already: min(missing,40)*0.85 max 34 +14=48. Good. Shield 22, rapid 18.
Plan pickups:
```
      const ed = Math.hypot(p.x - me.x, p.y - me.y);
      const maxEd = (p.type === 'heal' && hp < 50) ? 620 : 400;
      if (ed > maxEd) continue;
      const dh = ...
      if (hillActive) {
        let maxDh = hr + 150;
        if (p.type === 'heal' && hp < 50) maxDh = hr + (retreating ? 480 : 300);
        else if (earlyPhase) maxDh = hr + 220;
        if (dh > maxDh) continue;
      }
```
If early phase pickup outside hr+220; okay. If map large, pickups at 560,360 center etc. Spawn 3 items at (560,360), (220,360), (900,360); hill at 560,360 maybe pickup at hill? heal at center! Actually initial pickups: repair (560,360), shield (220,360), speed (900,360). Hill initially center 560,360; pickup at center. In early phase, if center dangerous, going there for heal maybe conflict. Pickups scoring penalizes hill? `s -= max(0, dh-hr)*0.09` none for center; enemies nearby penalty; maybe still goes center for heal if val 48. That might draw into early brawl. Team plan says Flash takes speed (900,360) outside; Kimi shield; Neon heal. We don't want go center heal; let Neon (leader) take center. Our bot can't know roles? We know our team name, botId. Could prioritize speed/outer pickups, avoid center heal early if enemies near hill. Current pickup value heal high only if hp missing; at start hp100, heal value 0 (missing 0), so ignored! Good. At full hp, shield 22, rapid 18; speed is not a pickup type (only heal/rapid/shield; "极速" maybe rapid? Actually pickups types listed heal, rapid, shield; 极速 likely rapid? The rules say "维修包、护盾、极速"; pickup types heal/rapid/shield, so 极速=rapid? Rapid shortens cooldown; yes). So at start, pickups shielded/rapid. Our bot may go for rapid at (900,360) depending spawn. Good. We don't need role-specific pickup except avoid center heal when full. Good.
  - At start full HP, heal not considered; fine.
  - `if (!found) forceReplan`; previous works.
Candidate addCand:
```
      if (hillActive) {
        const dCz = Math.hypot(cx - hx, cy - hy);
        const maxD = retreating ? hr + 340 : hr + 180;
        if (dCz > maxD) return;
      }
```
But if hill is near map edge, radial candidates clipped.
Radii generation:
```
    if (hillActive) {
      const radii = [0.28, 0.58, 0.84, 1.02];
      const angN = 16;
      ...
      const flankR = [1.3, 1.62];
      for ... angN 12
      addCand(hx, hy);
      if (Math.hypot(me.x - hx, me.y - hy) > hr) { ... entry }
      if (retreating) {
        for (let k = 0; k < 12; k++) {
          const a = k * Math.PI / 6;
          addCand(me.x + Math.cos(a) * 120, me.y + Math.sin(a) * 120);
          addCand(me.x + Math.cos(a) * 220, me.y + Math.sin(a) * 220);
        }
      }
    } else {
      addCand(hx, hy);
      if (retreating) {...}
    }
```
Need be careful `addCand` uses `seen` and tile center; radial candidates appear if within maxD. Good.
Could also add candidates around current position when not retreating to keep flank? Existing cfg only around hill; early flank ring at hr+155. Fine.

Path hazard:
```
        const avoidR = retreating ? 96 : 60;
        for enemies:
          if d2 < avoidR*avoidR h += (avoidR - sqrt(d2))*(retreating ? 0.14 : 0.075);
```
But if early and in hill fighting, enemies hazard may make path avoid; okay.

Threat pseudo bullets:
Add after bullet loop:
```
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!hostile(e)) continue;
    if (e.cooldown !== undefined && e.cooldown > 0.14) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    if (Math.abs(_normAng(et - toMe)) > 0.16) continue;
    if (Math.hypot(e.x - me.x, e.y - me.y) > threatRange) continue;
    const pb = {
      x: e.x + Math.cos(et) * (tankR + 4),
      y: e.y + Math.sin(et) * (tankR + 4),
      vx: Math.cos(et) * bulletSpd,
      vy: Math.sin(et) * bulletSpd,
      bounces: 0,
      maxBounces: maxBounces,
      damage: baseDamage
    };
    const tr = traceBullet(pb);
    let min2 = 1e12;
    ...
    if (min2 < 190*190) { tr.dmg=baseDamage; tr.virtual=true; threats.push(tr); }
  }
```
But note if enemy cooldown undefined? In state, cooldown should be present. If undefined, should we assume ready? Could fire; condition `(e.cooldown === undefined || e.cooldown <= 0.14)`; but undefined maybe unknown, better not false? Previous aiming uses `e.cooldown === undefined || e.cooldown <= 0.12` as ready to fire; consistent. Use ready. Could add only if `e.cooldown !== undefined` to avoid too many virtual threats? State has cooldown. Use `if (e.cooldown !== undefined && e.cooldown > 0.14) continue;`. If undefined, include. This may add 9 virtual threats always if aimed at us; but only when turret points at us within 0.16 rad, likely few. Good.
  - Need avoid duplicate with active bullet; okay.
  - Enemy bullet spawn from muzzle may be at e.x + cos*(e.radius? tankR). The bullet could start inside wall if enemy adjacent; trace handles. Fine.
  - But enemies' turretAngle could be targeting ally; aimDiff to me ensures targeting me. Good.
  - This threat used in danger and evasion; could make movement more cautious in fights, good.

Evade eval:
```
  function evalTrajectory(tr) {
    ...
    let minEnemy = 1e9;
    for (let ei=0; ei<enemies.length; ei++) {
      const e=enemies[ei]; if(!hostile(e)) continue;
      for (let i=0;i<=SIM_N;i+=2) {
        const dx=tr.xs[i]-e.x, dy=tr.ys[i]-e.y;
        const d2=dx*dx+dy*dy;
        if (d2<minEnemy*minEnemy? no)
      }
    }
```
Better compute min distance over trajectory vs enemy position; SIM_N=40, step 2 =21 points *9 enemies =189; times candidates (up to 34) =6426; fine.
```
    let minEnemy = 1e9;
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei]; if (!hostile(e)) continue;
      for (let i = 0; i <= SIM_N; i += 2) {
        const dx = tr.xs[i] - e.x, dy = tr.ys[i] - e.y;
        const d = Math.sqrt(dx*dx+dy*dy);
        if (d < minEnemy) minEnemy = d;
      }
    }
    if (minEnemy < 90) sc -= (90 - minEnemy) * (retreating ? 0.9 : 0.5);
    if (minEnemy < 46) sc -= (46 - minEnemy) * 1.6;
```
But `sc` defined after zone? Need place after sc initialized. In evalTrajectory, code computes minGlobal/expo, zone, wall then `let sc = ...; sc -= expoPen; if maxZone...; if wall...; return`. Add enemy penalty before return. Good.
Maybe also penalize trajectory close to threat bullet even if not current? Already threats. Good.
Base evasion: when retreating, baseTr nav; evasion chooses. Good.
Could bias evade away from enemies in base? eval includes.

Aim:
Modify direct options:
```
    const t = interceptTime(...);
    let kLead;
    if (t <= 0.30) kLead = 0.98;
    else if (t <= 0.55) kLead = 0.94;
    else kLead = 0.88;
    const tx = ...
    const spreadRaw = (1 - kLead) * lat * t + 52 * t * t + 11;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.02, 0.94);
    const clear = (t > 0.02 && t < 1.5 && dist < 580) && bulletClear(...);
```
Wait kLead lower than 1 causes lead error; for t>0.55, 0.88 underlead. Underlead error = 0.12*lat*t; at lat 100, t .7 => 8.4px; within radius. Random direction change dominates. Could use 0.92 for long, 0.96 mid, 0.99 near. Let's use more accurate:
```
if (t <= 0.25) kLead = 0.99;
else if (t <= 0.5) kLead = 0.95;
else kLead = 0.90;
```
At t 0.7 lat100 error 7px. Fine. Previous 0.85 error 10.5; small. Hit rate maybe also due not leading when target velocity; hmm. Use 0.93 for long? Prediction in interceptTime returns collision time assuming constant velocity and bullet speed; if lead 1.0 is exact. Actually interceptTime solves exact collision time for constant velocity; using kLead<1 deliberately underleads. Why did previous use <1? Maybe because bullets trace discrete? No, exact time. Using kLead=1 should be optimal for constant velocity. Target changes direction unpredictably, so half-lead may be optimal if random walk; but stationary/straight targets hit. If target is moving perpendicular, exact lead needed. Use kLead = 0.92-0.97; previous 0.85 too low. Let's set:
```
if (t <= 0.3) kLead = 0.98;
else if (t <= 0.6) kLead = 0.94;
else kLead = 0.88;
```
Good.
  - Spread model should reflect miss chance; keep.
  - `kill` condition `eShield <=0 && ehp <= baseDamage`; if e.hp 10 etc. Good.
  - score `value*p + kill*...`. Maybe add `if (retreating && !kill) score *= 0.8`? Not necessary.
  - BankCands if `!clear || p < 0.28`; okay. Bank `spreadRaw = lat*t*0.2 + 60*t*t + 15`; p; if !kill and p<0.50 continue; kill p<0.28 continue. Change.
  - Direct pMin:
```
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.28 : 0.50;
    else if (best.kill) pMin = 0.14;
    else if (best.threat && best.dist < 180) pMin = 0.24;
    else if (best.inHill && best.dist < 230) pMin = 0.26;
    else pMin = 0.36;
```
Maybe inHill pMin 0.26 vs before .20; target hit >35. In hill close, target may be moving; actual hit maybe 30. We can set 0.28. Threat .24. Normal .38? Let's choose: normal 0.36, inHill<230 0.27, threat<180 0.24, kill 0.14, bank 0.50/0.28. But p formula may give p 0.35 for moderate shots; threshold filters many. Hit rate maybe increases.
  - If retreating and best.p <0.30 and !kill, perhaps don't fire to reduce wasted shots; but self-defense at close threat matters. Threat pMin .24; okay.
  - What about target behind brick: direct clear false; bank; findBankShot requires line clear to wall and from wall; okay.
  - Brick attack: when no best, aims brick. Maybe if early and enemy behind brick in hill, breaks; fine. Limit brick attack to enemies not too far? Current if inHill or dist<=380. Good. But shooting brick not counted hit; we could reduce wasted shots by only brick shoot when currentBrick or enemy inHill; same. Could leave.
  - In `enemyInfo` value maybe add hill/team ownership:
```
    if (inHill) value += 28;
    ...
    if (inHill && hill.ownerTeam && hill.ownerTeam !== me.team) value += 6;
```
Helpful. If enemy in hill and enemy team owns, focus. Add.
  - Low HP target in hill already. Good.
  - If enemy is targeting ally? not known. Could check etA vs ally angle; skip.

Radio:
```
  let say;
  const canSay = tick - (...) >= 180;
  if (tick === 1 && !memory.said) { memory.said=true; say='侧翼就位，观虎控道具，合火低血'; }
  else if (ticksToShift > 0 && ticksToShift <= 180 && nextShiftTick !== null && memory.saidShift !== nextShiftTick) { memory.saidShift=nextShiftTick; say='锁圈 转点强占，侧翼先清'; }
  else if (canSay && retreating) { say='退换 我残血撤，补点靠圈'; }
  else if (canSay && hillActive && hill.ownerTeam && hill.ownerTeam !== me.team && Math.hypot(me.x-hx, me.y-hy) > hr) { say='合火 先停分再清圈'; }
  else if (canSay && best && best.inHill && best.e && (best.e.hp ?? maxHp) <= baseDamage*3) { say='合火 集火圈内低血'; }
  else if (canSay && earlyPhase && enemiesInHill >= 2 && hp > 65) { say='观虎 避战收利，等转点'; }
```
Ordering: if retreating due low hp even at shift, shift call first; okay. "退换" every 3s while retreating could spam; throttle 180 frames (3s). Maybe increase lastSayTick for retreat? 180 is fine but if retreat lasts 2s, says once. If canSay false after first? At tick1 lastSayTick=1; next say after 181. Shift at 900 can bypass canSay but shift condition doesn't check canSay; says even if said something 1 sec earlier; okay once per shift. Use saidShift. Good.
  - "合火 先停分再清圈" when enemy owns and we are outside; every 3 sec if condition persists; could spam. Add memory.lastEnemyOwnerSay? Not necessary but maybe threshold. Could use canSay 180; okay. In 3v3v3v3, three seconds.
  - "观虎 避战收利，等转点" if early 2 enemies in hill; maybe useful. But if shift call at 900 etc. Good.
  - Say length check: '侧翼就位，观虎控道具，合火低血' count 15? 侧1翼2就3位4，5观6虎7控8道9具10，11合12火13低14血15. good. '锁圈 转点强占，侧翼先清' ~12. '退换 我残血撤，补点靠圈' ~12. '合火 先停分再清圈' 9. '合火 集火圈内低血' 9. '观虎 避战收利，等转点' 11. Good.
  - `memory.lastSayTick = tick` at end; if say from first or shift, yes.

Need ensure `memory.saidShift` logic at nextShiftTick changing: At tick0 nextShiftTick=1080; ticksToShift 1080; no say. At tick900 ticks 180; says '锁圈'; saidShift=1080. At tick1080 shift, nextShiftTick=2160; ticks=1080; no say. At tick1980 ticks=180; says again. Good.
- What if initial nextShiftTick less than 180? say at tick1? tick1 first say triggers; shift condition else-if not; next tick shift condition says '锁圈' immediately, maybe twice. Acceptable rare.

Need `tick` maybe 0 first; `if (tick===1)` call may be at tick1. Good.

Memory reset firstShiftTick. In resetTransient set `memory.firstShiftTick = undefined;`.
After reset calls, set:
```
  if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) {
    memory.firstShiftTick = nextShiftTick;
  }
```
But if new map and tick0, nextShiftTick=1080 -> set. Good.
`earlyPhase` computed after. Use in tacticalScore.
Potential issue: resetTransient also resets `memory.hillX/Y`, so force replan. Good.
When hill shifts, memory.hillX/Y updated in plan; `if abs>10 forceReplan`. Good. But `memory.hillX` set only in plan; after reset undefined. fine.

Add `myTeamScore` parse:
```
  let myTeamScore = 0;
  if (hill.teamScores && me.team !== undefined) {
    const sv = hill.teamScores[me.team];
    if (typeof sv === 'number') myTeamScore = sv;
  }
```
`enemyHillScore` as before.
`targetScore`: `const targetScore = (typeof hill.targetScore === 'number') ? hill.targetScore : 100;`
Need if `hill.teamScores` absent; fine.

Candidate `addCand` relocation when blocked: It scans dr -3..3 and finds nearest walkable. For outer/radial maybe okay. But if candidate in wall, relocation might move into hill or enemy; scoring evaluates. Fine.
`seen` used; center candidate processed after rings? Ring order then center; if same tile as center, center skipped; tile center is same. okay.
`earlyPhase` flank candidates at hr*1.3=119.6, hr*1.62=149; filter maxD=hr+180=272. good.
`tacticalScore` for outside dH=150: hb base = 26 - (150-92)*.14=26-8.12=17.9 +8=25.9; inside free 30. Good. At dH=180: 26-12.3=13.7+8=21.7; okay.
At after shift outside dH=150: 17.9; inside 42. Strong.
Retreating candidate around me at 220 might be dCz > hr+340? max 432 from hill; okay if me near hill. If me far, candidate maybe within maxD? If me is 600 from hill and retreating, radial candidate 220 might be 380-820 from hill; filter `dCz > hr+340=432` may reject far direction away from hill, bad! If we are far from hill and retreating, we want escape but filter rejects beyond 432 from hill. Should relax when retreating to no hill distance filter? In addCand:
```
if (hillActive && !retreating) { if (dCz > hr+180) return; }
if (hillActive && retreating) { if (dCz > hr+600) return; } // allow far
```
But map max distance ~700; allow all. Use `const maxD = retreating ? hr + 620 : hr + 180;`. Good. If me far, escape candidate accepted. If hill near edge, map bounds. Good.
Also `tacticalScore` hill distance dH > hr: hb max(0, 26 - (dH-hr)*.14), zero far; retreating bonus near; okay. `ticksToShift` penalty pulls toward center even retreating—could drag low HP toward hill! In tacticalScore after hill block, `if ticksToShift <=180 ... s -= max(0,dH-hr*.45)*.055;` For retreating low HP, maybe don't pull; condition `if (!retreating && ticksToShift<=180...)`. Good. For normal, pre-shift positioning. Add.
Also early phase before shift: at tick~900 to 1080, `ticksToShift<=180` pulls toward center; captain says pre-shift side翼收; maybe okay, but could expose. Reduce factor to 0.04. Keep maybe.
- `pickupScore` hill penalty maybe for retreating heal far from hill: `s -= max(0,dh-hr)*0.09` could penalize heal far; low hp heal needs; reduce if retreating & heal: `const hillPull = (retreating && p.type==='heal') ? 0.03 : 0.09;`. Good.
- In plan, pickup selection `if (ed > maxEd)`; for heal low hp maybe 620. Good.
- Pathfinding hazard zone: zone active false in squad4 (shrinking false); code handles. Good.

Retreat escape goal might choose a pickup if heal; otherwise radial. But tacticalScore for radial outside hill with enemies far maybe near ~300, s = -dSelf*0.02 (e.g. -4 for 200px), danger, near bonus +? if no enemies near, hill hb=0, near>300 +2, losCount 0 +1.5 +4.5 retreat = +8; good. Candidate inside hill hb low 0.08*42=3.4, near penalty, so escape wins.

But `tacticalScore` for radial far outside and `near` computed to all enemies; if enemies all near hill and we're at hill, radial 220px away may have near 220, penalty (130?) no, near>130 no; crowdPen none; losCount maybe 0 => bonuses; dSelf -4.4; s ~6; escape. Good.

Now threat pseudo bullets might be too aggressive? We can include. But one thing: active bullets list includes own team? skip. Enemy team's bullets from allies? skip friendly. Pseudo loop only enemies. Good.
- In 3v3v3v3, enemies may be 9; pseudo trace 9*40 per frame; okay.

Potential CPU: plan every 8 frames; candidate score calls `fastLos` up to 9 enemies; 114*9=1026 fastLos, each ~length/10 steps up to 60 steps; ~60k pointBlocked; maybe 2-4ms. Plus A* and threat. Within 16ms likely. To reduce, fastLos could skip if distance <240? It does if d<430. Fine. Could reduce flank angles to 8 for outer and radial 8; total ~64+16+16=96. Let's use 12 inner? Keep 12 angles for inner radii too? 4*16=64 good. Outer 2*12=24; radial 2*12=24 -> 112. Fine. If performance concerns, use 10 angles for radial. Keep.
- Note planning every 8 frames; previous avg 1ms. New maybe 2-3ms. Good.

Let's check path/evade simulation uses `turnRate` 3.8; fine.

Critical issue: previous `findPath` A* heuristic uses diagonal? yes Manhattan*0.69. Fine.
- `blocked` includes bricks; A* with allowBrick true lets path through bricks. `smoothPath` segClear with rad 16.5 will see brick blocked, no smoothing through. Next node brick and navDist <105 -> currentBrick; stops and shoots. But if path node is beyond brick? A* cells path enters brick cell; it stops at before brick and shoots; once brick destroyed, next replan path clears. Good.
- If brick durability 3, shoot 3 times; p brick accuracy? turret tolerance .085; brick distance <150; fine. `brickLineClear` checks first blocked is brick; good. Brick break shots count as shotsFired but not hits? bricksBroken 4 in previous, hit rate 25% included? 48 shots 12 hit = 25%; if 4 brick shots, enemy hit rate 12/44=27%; still. Don't worry.
- Could use bank shot to hit enemies behind steel; current findBankShot only steel faces? buildFaces includes boundary and steel faces, not brick. Good. max bounce 1. Good.

Aiming lead: `interceptTime` uses target velocity; good.
- `spreadRaw` with `52*t*t` vs previous 58; lowering spread increases p; threshold also; actual hit rate? We raised threshold; fine. Maybe keep 55. Let's set 55. `+11`.
- Direct `dist < 580` but t<1.5; at close target moving away, t could >1.5 even dist small? target speed 105, bullet 360, relative 255; time dist/255; for 300px t1.18; for 500 t1.96 -> false. Good, won't shoot fleeing far targets. For approaching targets relative 465 faster. Fine.
- In hill, target maybe <230; t <.65; p decent.
- `pMin` normal 0.36; at 245px t maybe .68 if stationary? dist 245 /360=.68; spread 55*.46=25.3 +11 + lead term (0.06*lat*.68=4 if lat100)=40.3 -9.9=30.4; p=21/51.4=.41; fires. At 400px t1.1: 55*1.21=66.6+11+? -9.9=70; p=.23 <.36; no fire unless in hill/threat/kill. That may reduce long shots in open sniper map, improving hit rate but maybe no damage at range. In open map, to hit at 400px low chance; team relies on close hill. Fine.
- In hill, distance 230: t .64; p .42; pMin .27; fires. Good.
- Kill pMin .14: fires even low p at low HP enemy; kill value; could waste but securing kill +3 and deny. fine.
- Bank shot threshold 0.5; p formula maybe max 0.9; at close bank p high; useful. Bank shot at close with wall maybe.

Need ensure `best.e` for bank is original enemy; yes.

`value` addition:
```
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (inHill && hill.ownerTeam && hill.ownerTeam !== me.team) value += 6;
```
Maybe if hill.ownerTeam === our team and enemy in hill contesting, also +6? They are in hill; +28 already. Add only enemy owner. Good.
- Also target enemy targeting us threat +10; close +6. Good.
- If enemy shield >0, direct p kill false; value -6. Shooting shield still removes shield; after one hit next kill. Maybe okay.

`findBankShot` uses memory.faces; if stale? reset/plan sets faces; before plan? plan runs before aim on tick0. If no plan? called. Good.
- `memory.faces` maybe built after path; fine.

Evasion pseudo threat: If enemy cooldown undefined, include; at spawn cooldown maybe 0.35? Actually spawnCooldownSec 0.35; would not be ready until .35 so cooldown >0.14 early. Fine.
- `traceBullet` with dummy b lacks `life` irrelevant. `maxBounces` rules.bounces 1.
- Bullet starts at e.x+cos*(tankR+4)=22px out; might skip near wall collision; okay.
- Add pseudo threat after bullet loop, before threats used. Good.
- If same enemy firing at us and active bullet; duplicate trace; harmless.
- If enemy behind steel wall but aiming at us with bounce? Pseudo straight trace bounces off steel (maxBounces 1), might produce a bounce path that could hit us; good. If wall brick, absorbed; no threat. Nice.

Danger field: loops threats; pseudo included. `w0 = tr.dmg/baseDamage`; good.

Retreating condition uses closeEnemies; if 9 enemies but far, no. Good.

Memory `evadeHeading` etc. fine.

`resetTransient` add `memory.firstShiftTick = undefined;`. Also maybe reset `memory.lastRetreatSay`; not needed. `saidShift`. Good.

One more issue: in plan, `alliesInHill` reset after? It is module-scope variable inside think `let alliesInHill = 0;` defined before tacticalScore? In previous code, `let alliesInHill = 0;` is defined before tacticalScore? Let's check previous: `pickupValue` then `let alliesInHill = 0;` then `tacticalScore`. Yes. Plan sets it each plan. Good. `retreating` computed before plan; tacticalScore uses.

Plan candidate `addCand` when `seen[idx]` prevents same tile. For flank rings etc, tile center. Good.

Let's draft complete code.

Potential issue with `return` inside `addCand` defined as function expression: valid. Good.
Potential issue `const` inside loops etc; fine.

Let's ensure no use of undefined `enemiesInHill` in tacticalScore before declared; declared at think top. Good.

Let's write full code in final. Need be careful with length; around 1100 lines maybe. We have token budget. Could we shorten by using previous code plus edits? Final must be complete; can deliver ~1000 lines. Fine.

Let's review notes content:
- Round 5: 5th, 43.78, 3 wins, 3 kills, 1 death, 25% (12/48), dmg132/taken128, hill 0.1/3.9s, avg survival 19.28, stuck1.06%, mud10.4%, blocked0, zone0, avgMs1.07/max4.43.
- Critical: map2 tick945-1086, hp58→16→2→0, 3 enemies 36-66px, no retreat; fired at 1080, dead at 1086. Map1 brick maze stuck 3.5%; map4 2 kills but hill 0, damage18? Wait map4 damageDealt 18? It says kills 2, damage 18, odd (kills maybe stole low HP). Not necessary.
- What changed:
  1. Squad4 awareness: 9 enemies; team score/leader/target; role: early flank/pickup, then lock circle after 18s; early inside only free/deny; `firstShiftTick`.
  2. Retreat mode: hp thresholds + close enemies; heavy hill weight cut, escape candidates around self, heal priority, avoid enemy LOS/path hazard; prevents low HP death.
  3. Threat detection: virtual enemy shots when turret aimed & ready; evade penalizes enemy proximity; more robust 3v3v3v3 crossfire.
  4. Aim: lead more exact (0.88-0.98), shorter max range (580) & t<1.5, pMin 0.36 normal/0.27 hill/0.24 threat/0.14 kill, bank 0.50 non-kill; reduce wasted shots, target hit >35.
  5. Radio codes.
  6. Keep stuck, A*, brick fallback, pickups, rulesVersion/reset.
- Guesses: early 18s avoidance may cost early hill points if enemies don't contest; pMin high may lower shots/damage; virtual threat may cause too much evasion; heal route risk. Verification: hillScore/hillSec, teamScores, deaths/low HP survival, hitRate, shotsFired/damage, avgMs, stuck, blocked, map breakdown. If hit rate up but damage drops, lower pMin slightly; if hill still low, raise inside weight after shift and reduce danger; if deaths low hp still, check heal distance/escape.

Need mention "上回猜错就认": previous notes guessed pMin 0.30 and hill 34 would improve; result 25% and hill 0.1. Admit.

"赛后发言" maybe after this upcoming round? They expect one or two sentences perhaps pre-match banter. We can write "上轮占点0.1、残血白给认了；这轮先停分再收残，绿队三席圈里见。" That's 23? Count: 上1轮2占3点4 0(5) .6 1(7) — maybe chars; Chinese punctuation. Fine. Could be 24. No need extra.

Now let's write the code carefully, perhaps copy previous and insert modifications. Let's build in sections mentally to avoid omissions.

Full code:

```
function _clamp...
function _normAng...

function think(state, memory) {
  if (!memory...)...
  ...
  const friendlyFire...
  const hp...
  const targetScore...
  const hill...
  ...
```
Wait previous code sets `const hill` after zone; then computes enemyHillScore. We need `targetScore` and `myTeamScore` after hill. Let's rewrite top:

```
  const hill = state.hill || {};
  const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;
  const hx = ...
  const hy = ...
  const hr = ...
  const targetScore = (typeof hill.targetScore === 'number') ? hill.targetScore : 100;
  const nextShiftTick = ...
  const ticksToShift = ...
  let myTeamScore = 0;
  let enemyHillScore = 0;
  if (hill.teamScores) { for tk ... if (tk !== me.team) max; else? }
```
Need `myTeamScore` separate. If teamScores includes our team; use `if (tk === me.team) myTeamScore = sv; else max`. Or two loops. Use one:
```
  if (hill.teamScores) {
    for (const tk in hill.teamScores) {
      const sv = hill.teamScores[tk];
      if (typeof sv !== 'number') continue;
      if (tk === me.team) myTeamScore = sv;
      else if (sv > enemyHillScore) enemyHillScore = sv;
    }
  }
```
If me.team undefined, myTeamScore 0; fine.

Then enemies, allies, bullets, pickups, n. hostile. Compute enemiesInHill etc. `retreating`.
Then terrain arrays.

Then scenario/mapIndex/rulesVersion; resetTransient including firstShiftTick.
After reset:
```
  if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) {
    memory.firstShiftTick = nextShiftTick;
  }
  const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 30;
```
Wait if resetTransient called at tick0 after enemiesInHill? reset calls before plan; fine. But `retreating` computed before reset, independent. Good.
Need ensure `memory.firstShiftTick` set after reset; yes.

Terrain function etc same.

Threat loop; include pseudo after existing threats loop. Note `danger` function after threats; pseudo must be added before danger accumulation. Put pseudo loop before `const danger`. Let's structure:
```
  const threats = [];
  const threatRange = ...;
  for bullets ... { ... }
  for enemies ... { ... pseudo ... }
  const danger = new Float32Array(n);
```
Good. Need in pseudo trace, `traceBullet` defined before; yes.

One subtlety: `threatRange` uses bulletSpd*SIM_N*SIM_DT + tankSpeed*... +110. Pseudo enemy distance check. Good.
Min distance for pseudo: if min2 <190². `tr.dmg = baseDamage`. `tr.virtual = true`. Push.
Could include only if `!e.shield`? no.
If enemy within 190 but turret aimed at us; good.

Danger accumulation includes pseudo and active bullets; weight. Fine.

PickupValue etc. `alliesInHill` defined before tacticalScore.

TacticalScore use `enemyHillScore`, `myTeamScore`, `targetScore`, `earlyPhase`, `hp`, `retreating`, `alliesInHill`, `ticksToShift`, `enemiesInHill`, `enemiesNearHill`, `hill`. Good.

No `upperX`, `upperY` in tacticalScore; remove.

FindPath hazard uses retreating. Plan candidate. Let's ensure `addCand` filter uses `retreating` variable. Good.

In plan, before candidate generation, `alliesInHill=0; ...`. Then previous goal etc. Add `const early = earlyPhase` not needed.

`if (hillActive)` candidate rings:
```
      const radii = [0.28, 0.58, 0.84, 1.02];
      const angN = 16;
      for ... 
      const flankR = [1.3, 1.62];
      for (let ri=0; ri<flankR.length; ri++) {
        const rad=hr*flankR[ri];
        for (let k=0;k<12;k++) { ... }
      }
      addCand(hx, hy);
      if (Math.hypot(me.x - hx, me.y - hy) > hr) {
        const a = Math.atan2(me.y - hy, me.x - hx);
        addCand(hx + Math.cos(a) * (hr - 10), hy + Math.sin(a) * (hr - 10));
      }
      if (retreating) {
        for (let k=0;k<12;k++){
          const a=k*Math.PI/6;
          addCand(me.x + Math.cos(a)*120, me.y+Math.sin(a)*120);
          addCand(me.x + Math.cos(a)*220, me.y+Math.sin(a)*220);
        }
      }
```
If not hillActive but retreating, add radial around me too:
```
    } else {
      addCand(hx, hy);
      if (retreating) { ... }
    }
```
Could duplicate code; define function `addEscapeCandidates`? Simpler copy small loop. Or define before if:
```
    if (retreating) { radial }
```
Place after if/else. Good. But radial around me might be far from hill; filter uses retreating max; okay.
```
    if (retreating) {
      for ... addCand...
    }
```
Do after hill/else. Good.

Pickups after candidates. See earlier.

Pathfinding: if bestGoal null fallback. Good.

`findPath` function uses `retreating` closure? It is defined before plan and can read variable defined earlier in think; yes. Add in hazard.

Plan called only after `retreating` computed (yes).

Aiming: update values and pMin. Bank.

Radio.

Output.

One concern: `memory.firstShiftTick` reset in `resetTransient`; `resetTransient` function defined after `firstShiftTick`? It references memory only. Then after reset we set. Good. But when rulesVersion changes mid-match, reset then firstShiftTick set to current nextShiftTick; fine.

Another concern: `const earlyPhase` uses `memory.firstShiftTick`; after plan etc remains constant for frame. Good.

One more subtle issue: `enemiesInHill` uses `hr+4`; inside threshold `hr-5`. Fine.

Hill team score variables: `hill.teamScores` could be undefined; default. `hill.ownerTeam` maybe null; compare. `hill.contested` boolean.

Pseudo threat and `threats` use `maxBounces` variable defined. Good.

In evalTrajectory, loops over all enemies each call; `hostile` function call overhead okay. Use `enemies[ei]`. Good.

In evasion `baseEv.clear < 46`; if threats pseudo only and base path clear 50 maybe no evade; okay. With more threats, maybe base clear 44 triggers. Good.

Could increase evade margin to 50 for squad4? `if (baseEv.clear < 46)`; margin 46. In 3v3v3v3, with 9 enemies, threats multiple; maybe margin 50. Let's set margin=52? Slower. Keep 46; enemy proximity added. Maybe `if (baseEv.clear < 50)`? Current eval `minGlobal`. If base clear 47, likely safe; no need. In critical died; virtual threats and retreat should help. We can set 48. Minor. Let's keep 46 to avoid jitter.

In evalTrajectory enemy proximity penalty: if minEnemy distance over trajectory < 90. If base path goes near enemies in hill, baseEv score lowered but baseEv.clear only bullet clearance; evade triggered only by bullets, not proximity. Navigation handles tactical. Good.

Retreat mode does not override evasion, but navigation goal escape. If bullets present, evade may choose direction not escape; but eval includes enemy proximity, so prefers away. Good.

`simTank` `terrainSpeedAt` for current x,y; if wall sets 0.7; fine.

Let's check code around `currentBrick` and pickups; unchanged.

Potential bug: In plan, `if (hillActive) { const dCz ... if (dCz > maxD) return; }` inside addCand, but `maxD` uses retreating true; okay. If hillActive false, no filter. Good.

`tacticalScore` for non-hill active no hill weight; center candidate. Fine.

Potential issue: `addCand` uses `seen` index; `prevTac` bonus. Good.

Let's think about earlyPhase on first match: At tick 0, `nextShiftTick` maybe 1080; memory.firstShiftTick set 1080. early true until tick 1050. Then from tick 1050 to 1080 early false? `tick < 1080-30` false at 1050; so aggressive last 0.5s before shift; plus ticksToShift pull. Good.
At tick 900 shift call. Good.
After shift, nextShiftTick=2160; memory.firstShiftTick remains 1080; early false. Good.
If hill doesn't shift? nextShiftTick null; early false; no early caution. Fine.

Will early phase avoid hill too much? Enemy team may score 100 by tick600 if uncontested. Our condition: if enemyHillScore >=45, inside hb=28; outside flank 25.6+4=29.6 if enemiesInHill>0; inside still 28 < outside 29.6, may stay flank, not contest. Enemy can keep scoring 10/s; by 45 points at 4.5s, we still flank. That's bad; need ensure contest when enemy leads. Increase inside to 34 when enemyHillScore >=45. Then inside 34 vs outside 29.6, will enter. Also if enemyHillScore >=60, more. Set inside hb = 34; and add if enemyHillScore >=70 inside +6? Let's set:
```
if (inside) {
  if (enemiesInHill === 0 && enemiesNearHill === 0) hb = 30;
  else if (enemyHillScore >= 45) hb = 34;
  else if (hill.ownerTeam === me.team && !hill.contested) hb = 22;
  else hb = 9;
}
```
If enemy score 45+, enters to deny. If enemy owner but score<45, hb 9; waits a bit; enemy could reach 45 in 4.5s; then enters. Good. In early plan "放中圈" but deny leader. Sounds good.
If enemy score 70 inside + maybe: add `if (enemyHillScore >= 70) hb += inside ? 6 : 0;` within early? Could add after early. Current code `if (enemyHillScore >=75 && !earlyPhase)`; change to apply regardless: `if (enemyHillScore >= 75) hb += inside ? 8 : 2;`. If early and 34+8=42. good. Let's use `if (enemyHillScore >= 75) hb += inside ? 8 : 2;` outside too (helps).
If my team owner and early not contested, inside hb22; outside? Enemy not in hill, enemiesNearHill maybe? If enemiesNearHill>0, inside hb22, outside flank maybe 25.9+? enemiesInHill 0 ->25.9; outside > inside, so leaves own hill! Bad if we own and no enemy inside. But if ownerTeam us, we should stay to score unless low hp or enemies near. Condition `hill.ownerTeam === me.team && !hill.contested` inside hb22; outside flank 25.9; might leave. Increase to 30? If we own and not contested, staying scores; should be high. Set 32. Early free 30, own uncontested 32, deny 34. Then inside wins. Good.
But if enemies near hill not inside, staying inside scores until enemy enters; risk; but healthy. Fine.
So early inside:
```
if (enemiesInHill === 0 && enemiesNearHill === 0) hb = 30;
else if (enemyHillScore >= 45) hb = 34;
else if (hill.ownerTeam === me.team && !hill.contested) hb = 32;
else hb = 9;
```
If hill neutral, enemies in hill? hb9 wait flank. If hill neutral, enemiesNearHill>0 but no one in hill: hb9; flank. Fine. If hill neutral no enemies near: hb30 capture free. Good.

After shift inside 42; if enemy score >=75 +8. Good.

Low HP: `if (retreating) hb *= 0.35` plus hp multipliers; inside 42*0.45*0.35=6.6 for hp16; escape. Good. For hp58 retreat due 3 close: hp<64 0.8*0.35 => 42*.28=11.8; near penalties; escape. Good. For hp70 with 4 close (retreating): 42*1*0.35=14.7; still maybe escape. Good.

Wait `retreating` definition includes hp<=68 & close>=3; at hp58 close 3 yes. Good. At hp58 with only 2 close 60px (not retreating) hp<64 0.8; stays maybe. That's okay; 2 enemies close at 58 hp could still be risky. Maybe threshold hp<=62 close>=2? Let's adjust:
```
const retreating = hp <= 32 || (hp <= 55 && closeEnemies >= 2) || (hp <= 68 && closeEnemies >= 3) || (hp <= 78 && closeEnemies >= 4);
```
At critical hp58 with 3 close => yes. At 58 with 2 close: hp<=55 false, close>=3 false, so not; maybe should be hp<=62 && close>=2. Let's use `(hp <= 62 && closeEnemies >= 2)`; then hp58 with 2 close retreats. Good. At hp60 with 2 close yes; might be cautious but okay. Define:
```
const retreating = hp <= 32 || (hp <= 62 && closeEnemies >= 2) || (hp <= 72 && closeEnemies >= 3) || (hp <= 80 && closeEnemies >= 4);
```
If 3v3v3v3 9 enemies, close count could be 2 often; retreating when hp<62 and 2 within 170. That's reasonable. At full HP 100 not; at 60 yes. Good.
- Effective hull maybe shield; if shield >0, reduce retreat threshold? Could ignore; shield absorbs one shot (14), still 60 fragile. Fine.
- At hp50 two close, retreat; heal priority. Good.

`hp < 48` factor etc; consistent.

Now radio `retreating` may say "退换" at hp60 2 close even though not that low; but okay, "残血换防". Could say only hp<40 for radio? Use `hp < 40 && retreating` to avoid too many. In condition `else if (canSay && hp < 40)`; use. Good.
- "观虎" if early and enemiesInHill>=2; maybe only after canSay.
- "合火" enemy owner and outside; if early and enemy owner score <45, might say; okay.

Need think about `memory.said` reset; first say at tick1, but `canSay` computed tick - lastSayTick where lastSayTick reset -999; okay. `memory.lastSayTick` then 1; next at 181. Good.

Now notes full. Let's prepare.

"## 复盘与思考" should be in Chinese, concise but enough. Include data and changes. Maybe 4 paragraphs/bullets.

Example:
- 第5轮实测：第5名43.78分，3胜3杀1死，48发12中25%，有效伤害132/承伤128，均存19.28秒，卡墙1.06%，hillScore 0.1、圈内3.9秒。三局赢但自己没站圈，个人贡献靠击杀/伤害。
- 致命：砖墙迷宫第945-1086帧，血量58→16→2→0用2.35秒，三名敌人在36-66px，指令在±1间来回、1080帧还开火，既没退也没去维修；说明“34圈权重+低血×0.35”不够。上轮猜pMin0.30和圈权重能提命中/占点，实测25%/0.1，认错。
- 第6轮squad4：4队9敌、无缩圈、3人队、转点18秒、目标100。绿队分工：Neon主占、Kimi保命输出、我侧翼收割+补点；暗号合火/锁圈/退换/观虎。准备：前18秒不抢中圈，拿外道具、侧翼停分，只有圈空或敌队≥45分才进圈；18秒后锁圈，全员进点，低血先退换。
- 改动：1）读teamScores/leader/target + firstShiftTick；2）retreating + 圈权降 + 自身逃逸候选 + 维修优先 + 路径避敌；3）假想敌炮/瞄准线 + 躲弹加敌距惩罚；4）提前量0.88-0.98、射程580/t<1.5、pMin0.36/0.27/0.24/0.14，反弹0.50/0.28；5）无线电。
- 验证：看 hillScore/hillSec、teamScores、每局分图、死亡时hp/前后15帧、命中率、shots/damage、avgMs、stuck。若命中升伤害降回调pMin；若占点低提高锁圈后权重；若仍低血死查维修到达与逃逸候选；若avgMs>4降候选角数。

Need not too long but detailed. "下场怎么验证" explicit.

"## 战术笔记" full notes maybe similar but more structured. We can include "第6轮环境/分工/暗号/本版改动/保留/待验证". Use numbers.

"## 赛后发言": one or two sentences.

Let's ensure code block labeled javascript, complete.

Let's now write code fully. I need produce exact valid JS. Let's simulate mentally syntax.

I will write the code in final. Before that, maybe check line by line tricky parts.

Full code starting:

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
...
```
`const targetScore = (typeof hill.targetScore === 'number') ? hill.targetScore : 100;`
`const nextShiftTick = (typeof hill.nextShiftTick === 'number') ? hill.nextShiftTick : null;`
`const ticksToShift = nextShiftTick !== null ? (nextShiftTick - tick) : 1e9;`

Enemies etc. `hostile` function hoisted. `enemiesInHill` compute. `retreating`.

Terrain build same.

`resetTransient` function; add `memory.firstShiftTick = undefined;`. Also maybe `memory.planTick = -999`. good.

After reset:
```
  if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) {
    memory.firstShiftTick = nextShiftTick;
  }
  const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 30;
```
Wait if `memory.firstShiftTick` gets set at tick 0 after reset; yes.
But if `resetTransient` called when map index changes at tick 0? Sequence: tick0 reset; mapIndex memory undefined so no second reset? Code:
```
if (tick === 0) resetTransient();
if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
memory.mapIndex = mapIndex;
...
```
At tick0 memory.mapIndex undefined, no; fine. Then set firstShift.
If mid-match mapIndex changes (new match tick0) reset; then mapIndex undefined? memory.mapIndex set previous; reset doesn't clear mapIndex; then second condition memory.mapIndex !== mapIndex -> reset again; okay; then set. Good.

Terrain functions same.

Threat loop; pseudo. Note `maxBounces` maybe `rules.bounces !== undefined ? rules.bounces : 1`; okay.

Pseudo:
```
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!hostile(e)) continue;
    if (e.cooldown !== undefined && e.cooldown > 0.14) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    if (Math.abs(_normAng(et - toMe)) > 0.16) continue;
    if (Math.hypot(e.x - me.x, e.y - me.y) > threatRange) continue;
    const b = {
      x: e.x + Math.cos(et) * (tankR + 4),
      y: e.y + Math.sin(et) * (tankR + 4),
      vx: Math.cos(et) * bulletSpd,
      vy: Math.sin(et) * bulletSpd,
      bounces: 0,
      maxBounces: maxBounces,
      damage: baseDamage
    };
    const tr = traceBullet(b);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 190 * 190) {
      tr.dmg = baseDamage;
      tr.virtual = true;
      threats.push(tr);
    }
  }
```
Potential issue enemy cooldown undefined include virtual at all times if aimed; okay.
`traceBullet` expects b.maxBounces etc; yes.

Danger accumulation same. `addDanger` closure.

Pickup value same maybe adjust `heal`: `if (missing <=0.5) return 0;` good. `shield` check `(me.shield || 0) > 0`; if shield is boolean? `true > 0` true; okay. `rapid` handling: if number maybe remaining seconds; if boolean; okay.

`let alliesInHill = 0;` before tacticalScore.

TacticalScore code.

Check `const dFac = retreating ? 0.95 : (hp < 55 ? 0.75 : 0.55);` inside function okay.

Pickup score.

`buildFaces` same.

`smoothPath` same.

`findPath` hazard dynamic:
```
        const avoidR = retreating ? 96 : 60;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!hostile(e)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < avoidR * avoidR) {
            h += (avoidR - Math.sqrt(d2)) * (retreating ? 0.14 : 0.075);
          }
        }
```
This is inside loop for each cell; computing avoidR each cell; fine. Could move avoidR outside loops but okay. `retreating` constant.
Potential hazard can be high; okay.

A* same.

`bouncePoint`, `findBankShot`, `findBrickAttack`, `interceptTime` same.

Plan modifications.

In plan:
```
    if (hillActive) {
      ...
    } else {
      addCand(hx, hy);
    }
    if (retreating) { ... }
```
Wait we moved radial after if; good. Candidate order: if hill rings + center, then radial; `seen` prevents duplicates. Fine.
`addCand` filter:
```
      if (hillActive) {
        const dCz = Math.hypot(cx - hx, cy - hy);
        const maxD = retreating ? hr + 620 : hr + 180;
        if (dCz > maxD) return;
      }
```
But early phase flank ring at hr*1.62=149; maxD 272. good.
When not retreating, cannot select far escape; fine.
For retreat radial at 220 from me; dCz maybe up to hr+? if me inside hill, 220 < hr+620; if me far, allowed up to 620; good.

Pickups selection as above. Note `const maxEd` inside loop; okay.

Find path fallback same.

Replan check same.

Navigation same. `currentBrick`; pickups stop.

Stuck same.

`simTank` same. `evalTrajectory` add enemy proximity.

Let's write eval:
```
  function evalTrajectory(tr) {
    let minGlobal = 76;
    let expoPen = 0;
    for (let ti = 0; ti < threats.length; ti++) {
      const bt = threats[ti];
      const margin = 46;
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
    ...
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    let minEnemy = 1e9;
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei];
      if (!hostile(e)) continue;
      for (let i = 0; i <= SIM_N; i += 2) {
        const dx = tr.xs[i] - e.x, dy = tr.ys[i] - e.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < minEnemy) minEnemy = d;
      }
    }
    if (minEnemy < 90) sc -= (90 - minEnemy) * (retreating ? 0.9 : 0.5);
    if (minEnemy < 46) sc -= (46 - minEnemy) * 1.6;
    return { score: sc, clear: minGlobal, zoneEx: maxZoneEx, wallAt: tr.wallAt };
  }
```
Note `minD*minD` initialized 76²; if distance >76 no update; fine.
Potential if tr.wallAt 0 and standing near wall? okay.
Enemy proximity penalty visible even if enemies far? minEnemy large? only if <90; fine.
Evade base condition same. Candidate angles 16; `memory.evadeHeading`; same.
`simTank` in evade when unstick/navDist<2 uses stand; fine.

After evade, memory updates. Aiming.

Enemy info:
```
    let value = 42 - dist * 0.045 + lost * 0.16;
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (inHill && hill.ownerTeam && hill.ownerTeam !== me.team) value += 6;
```
`hill` closure available. Good.
`kLead` etc:
```
    let kLead;
    if (t <= 0.30) kLead = 0.98;
    else if (t <= 0.60) kLead = 0.94;
    else kLead = 0.88;
...
    const spreadRaw = (1 - kLead) * lat * t + 55 * t * t + 11;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
...
    const clear = (t > 0.02 && t < 1.5 && dist < 580) && bulletClear(me.x, me.y, tx, ty);
```
Bank condition `if (!clear || p < 0.28)`. Note if direct p low but clear, bankCands includes; okay.
Bank p:
```
    const spreadRaw = bc.lat * t * 0.2 + 60 * t * t + 15;
...
    if (!kill && p < 0.50) continue;
```
But previous bank `if (!kill && p < 0.40) continue;`; we change to 0.50. If kill allow p>=0.02? It didn't check kill p min; later pMin 0.28 but bankOpts includes kill even p 0.05; later `best` maybe chooses; pMin check prevents fire unless p>=0.28, so okay. Could skip if kill p<0.15? not necessary.
`pMin`:
```
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.28 : 0.50;
    else if (best.kill) pMin = 0.14;
    else if (best.threat && best.dist < 180) pMin = 0.24;
    else if (best.inHill && best.dist < 230) pMin = 0.27;
    else pMin = 0.36;
```
Good.
- Note `best.kill` for direct if shield <=0 and ehp <= baseDamage; yes.
- `best` direct p maybe 0.40; okay.

If no best, brick etc same; enemyInfo sort. For target aim fallback `aimAngle = atan2(...)`. Same.

Radio update.

One thing: `memory.aimTargetId` bonus +9 might lock target; okay.

Let's consider whether `retreating` should disable pickup other than heal? pickupScore for shield/rapid still maybe; if retreating and heal exists, heal prioritized. If no heal, shield might help; okay. For low HP, `pickupValue` heal val; shield val 22; heal 48; heal score higher. Good.

One concern: early phase and `firstShiftTick` if match duration 90s, first shift at 18s; good.

Potential issue: `addCand` if `blocked[idx]` relocates to nearest walkable within 3 tiles; for radial 220 beyond map returns? Initially it computes c,r and checks bounds before blocked; if outside bounds return; fine.

Now write notes and final.

Let's double-check code for a subtle bug in `traceBullet`: in previous code, when hitAny and bouncesLeft>0, it sets xs[i]=x, ys[i]=y (pre-collision position), then next step from x,y reflected. This traces bounce; okay.
Pseudo bullet start at enemy + 22 might be within wall if enemy adjacent to wall; trace first step: nx,ny; checks; okay.
Threat min distance includes k=0 starting at enemy, not us; fine.

Pseudo threat might add active self? enemies only; no allies. Good.
If enemy aiming at us but bullet blocked by brick, trace absorbed; min2 likely large; no threat. Good.
If steel bounce, trace bounce; could predict threat even if enemy didn't intend bounce; but ray toward us with bounce may hit; fine.

One more: `danger` addDanger only for non-blocked cells; if bullet path starts inside wall? no. Fine.

Hill score: our team hill score might get no personal contribution if allies also in; but even without being exclusive, personal scores split? "圈内队友平分个人贡献" means if 2 allies in circle, each gets half of team? If we enter, contribution. Good.

Let's write final response with sections in order. Must not include anything before "## 复盘与思考" maybe okay; start with that heading. Ensure code block complete. No tool calls.

Let's draft notes:
```
## 战术笔记
- 第5轮 squad2：第5名、43.78分、3胜、3杀1死；48发12中（25%）；有效伤害132/承伤128；均存19.28秒；hillScore 0.1/圈内3.9秒；卡墙1.06%（砖墙迷宫3.5%）；泥地10.44%；炮口被挡0；超时0、报错0；avgMs 1.07、maxMs 4.43。分图：十字6.28/砖墙5.7/狙击9.16/四象限6.18；3胜来自前3图，四象限0胜。
- 致命：砖墙迷宫945帧58血→975帧两弹在途→990帧16血→1035帧2血→1086帧死；三敌36-66px，指令在move ±1与0.42/0.72间反复，1080帧仍开火，没有退到维修/无视线位。结论：低血折减不够、没有明确撤退态、躲弹只看在途弹。
- 第6轮 squad4：3v3v3v3，无缩圈，4局#0十字→#1砖墙→#2狙击→#3四象限；hill初始(560,360) r92，18秒转点，目标100；每队3人；9敌2友；同队免友伤。绿队（Neon/Kimi Pro/我）：Neon主占，Kimi保命输出，我侧翼收割+补点。暗号：合火=集火前排，锁圈=转点强占，退换=残血换防，观虎=避战收利。
- 本版改动：
  1. 读hill.teamScores、targetScore、ownerTeam、contested；记录firstShiftTick。前18秒（firstShiftTick-30前）为earlyPhase：不主动进中圈，外侧环hr*1.3/1.62控道具/侧翼；圈空且无敌近才进；敌队≥45分或圈内敌多时进圈停分；转点后锁圈，圈内权重42，敌队≥60/75再加，己队接近目标守圈。
  2. retreating：hp≤32，或hp≤62且170px内≥2敌，或hp≤72且≥3敌，或hp≤80且≥4敌。撤退时圈权×0.35再叠低血系数（0.08/0.45/0.8），加自身120/220逃逸候选、维修优先（hp<50距离620、dh hr+480）、路径敌距惩罚96px，躲弹加敌距惩罚；低血不再被“转点拉圈”拉回。
  3. 威胁：除在途弹外，敌炮塔对准我且冷却≤0.14秒时补一条假想弹（含反弹）；evalTrajectory加90px内敌距惩罚。
  4. 射击：提前量0.98/0.94/0.88；直射限t<1.5、dist<580；pMin普通0.36、圈内近0.27、威胁近0.24、击杀0.14；反弹非杀0.50、杀0.28；圈内敌方目标+28，敌队占圈+6。
  5. 保留：40步弹道、16向正倒避弹、卡墙脱困、8帧重规划、A*砖墙fallback、道具估值、rulesVersion/map重置。无线电用新暗号，节流3秒。
- 待验证/猜想：earlyPhase是否在无人争圈时白白让分；pMin提高后命中升但伤害是否降；假想弹是否造成过度躲避；低血维修路线是否会被敌火截断；hr+180候选上限是否够侧翼；avgMs是否<16。
- 下场重点看：hillScore/hillSec、每局teamScores与胜负、分图数据、低血期存活/死亡快照、hitRate、shotsFired/damageDealt、kills/deaths、stuckRatio、mudRatio、avgMs/maxMs、timeouts/errors。
```
Good.

Review section:
```
## 复盘与思考
...
```
Mention actual data.

Let's ensure the final code no comments? Comments okay but minimal. We can keep no comments or little. The code previous has no comments mostly. Fine.

Let's write code now in full. I must be cautious token count, but output allowed. Let's generate.

Potential typo: `const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;` If hill.x null, hx uses W/2 but hillActive true if x !== undefined (null passes) — previous code same; null would active and hx fallback; okay.

`retreating` used in reset? no.

In `plan`, `alliesInHill` counts allies; good.

A* `findPath` references `retreating`; closure.

`tacticalScore` uses `hp` const; okay.

Let's verify no duplicate `const earlyPhase` or variable conflict. Fine.

One concern: `memory.firstShiftTick` is set after reset but `resetTransient` is function declaration inside think referencing memory. Fine.

When `tick===0`, reset sets `memory.planTick=-999` etc. Then `if (!memory.goal...) plan()`. Good.

In plan, `const prev = memory.goal;` before resetting; at tick0 memory.goal null. Good.

`pickupScore` uses `retreating`; defined earlier. Good.

Let's produce final.

## 完整回复

## 复盘与思考

第 5 轮实测第 5 名、43.78 分、3 胜 3 杀 1 死；48 发 12 中（25%），有效伤害 132、承伤 128，均存 19.28 秒，卡墙 1.06%，hillScore 仅 0.1、圈内 3.9 秒。三局赢在前三图，四象限 0 胜；我的分主要靠击杀与伤害，占点几乎没有贡献。

致命一局在砖墙迷宫：945 帧 58 血，975 帧两弹在途，990 帧 16 血，1035 帧 2 血，1086 帧被 gemini-helium 击毁；141 帧（2.35 秒）里三敌都在 36–66px，指令还在 move ±1、0.42/0.72 间反复，1080 帧仍开火，没有退到维修或无视线位置。上版把圈内权重 34、低血折减 0.35，并用 pMin 0.30 赌命中率，实测占点 0.1、命中 25%，这个判断错了：低血没有明确撤退态，躲弹也只看在途炮弹，没算敌人即将开火。

第 6 轮是 squad4：9 个敌人、3 人队、无缩圈、18 秒转点、100 分目标。绿队分工按队长拍板：Neon 主占，Kimi 保命输出，我侧翼收割兼补点；暗号“合火/锁圈/退换/观虎”。本版准备这样打：前 18 秒不抢中圈，走外侧环控道具、从侧翼停分，只有圈空或敌队到 45 分才进圈；转点后锁圈全员补点；低血先退换，不再为圈分硬撑。具体改动：①读 teamScores、targetScore、ownerTeam、contested，记录 firstShiftTick；②增加 retreating 撤退态、低血大幅降圈权、自身逃逸候选、维修优先与路径避敌；③把敌炮塔对准我且冷却将好的“假想弹”并入威胁，躲弹加敌距惩罚；④提前量改 0.98/0.94/0.88，直射限 t<1.5、dist<580，pMin 普通 0.36、圈内近 0.27、威胁近 0.24、击杀 0.14，反弹非杀 0.50、杀 0.28；⑤无线电换成新暗号。

下场验证重点：看 hillScore、hillSec、每局 teamScores 与分图数据，死亡前 15 帧血量和站位，hitRate、shotsFired/damageDealt、avgMs、卡墙与泥地比例。若命中升但伤害降，回调 pMin；若占点仍低，提高锁圈后圈内权重并减少圈内危险惩罚；若仍低血死，查维修到达路线与逃逸候选；若 avgMs 超 4ms，先砍外围候选角数。

## 战术笔记

- 第5轮 squad2：第5名、43.78分、3胜、3杀1死；48发12中（25%）；有效伤害132/承伤128；均存19.28秒；hillScore 0.1/圈内3.9秒；卡墙1.06%（砖墙迷宫3.5%）；泥地10.44%；炮口被挡0；超时0、报错0；avgMs 1.07、maxMs 4.43。分图：十字6.28/砖墙5.7/狙击9.16/四象限6.18；3胜来自前3图，四象限0胜。
- 致命：砖墙迷宫945帧58血→975帧两弹在途→990帧16血→1035帧2血→1086帧死；三敌36-66px，指令在move ±1与0.42/0.72间反复，1080帧仍开火，没有退到维修/无视线位。结论：低血折减不够、没有明确撤退态、躲弹只看在途弹。
- 第6轮 squad4：3v3v3v3，无缩圈，4局#0十字→#1砖墙→#2狙击→#3四象限；hill初始(560,360) r92，18秒转点，目标100；每队3人；9敌2友；同队免友伤。绿队（Neon/Kimi Pro/我）：Neon主占，Kimi保命输出，我侧翼收割+补点。暗号：合火=集火前排，锁圈=转点强占，退换=残血换防，观虎=避战收利。
- 本版改动：
  1. 读hill.teamScores、targetScore、ownerTeam、contested；记录firstShiftTick。前18秒（firstShiftTick-30前）为earlyPhase：不主动进中圈，外侧环hr*1.3/1.62控道具/侧翼；圈空且无敌近才进；敌队≥45分或圈内敌多时进圈停分；转点后锁圈，圈内权重42，敌队≥60/75再加，己队接近目标守圈。
  2. retreating：hp≤32，或hp≤62且170px内≥2敌，或hp≤72且≥3敌，或hp≤80且≥4敌。撤退时圈权×0.35再叠低血系数（0.08/0.45/0.8），加自身120/220逃逸候选、维修优先（hp<50距离620、dh hr+480）、路径敌距惩罚96px，躲弹加敌距惩罚；低血不再被“转点拉圈”拉回。
  3. 威胁：除在途弹外，敌炮塔对准我且冷却≤0.14秒时补一条假想弹（含反弹）；evalTrajectory加90px内敌距惩罚。
  4. 射击：提前量0.98/0.94/0.88；直射限t<1.5、dist<580；pMin普通0.36、圈内近0.27、威胁近0.24、击杀0.14；反弹非杀0.50、杀0.28；圈内敌方目标+28，敌队占圈+6。
  5. 保留：40步弹道、16向正倒避弹、卡墙脱困、8帧重规划、A*砖墙fallback、道具估值、rulesVersion/map重置。无线电用新暗号，节流3秒。
- 待验证/猜想：earlyPhase是否在无人争圈时白白让分；pMin提高后命中升但伤害是否降；假想弹是否造成过度躲避；低血维修路线是否会被敌火截断；hr+180候选上限是否够侧翼；avgMs是否<16。
- 下场重点看：hillScore/hillSec、每局teamScores与胜负、分图数据、低血期存活/死亡快照、hitRate、shotsFired/damageDealt、kills/deaths、stuckRatio、mudRatio、avgMs/maxMs、timeouts/errors。

## 赛后发言

上轮占点0.1、残血白给认了；这轮先停分再收残，绿队三席圈里见。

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
  const maxBounces = rules.bounces !== undefined ? rules.bounces : 1;
  const bounceBonus = rules.ricochetDamageBonus !== undefined ? rules.ricochetDamageBonus : 0;
  const baseDamage = rules.damage || 14;
  const friendlyFire = !!rules.friendlyFire;
  const hp = me.hp !== undefined ? me.hp : maxHp;

  const zone = state.zone || {};
  const zoneActive = !!zone.active;
  const zx = (zone.x !== undefined && zone.x !== null) ? zone.x : W / 2;
  const zy = (zone.y !== undefined && zone.y !== null) ? zone.y : H / 2;
  const zr = Math.max(1, (zone.radius !== undefined && zone.radius !== null) ? zone.radius : Math.hypot(W, H));

  const hill = state.hill || {};
  const hillActive = hill.active !== false && hill.x !== undefined && hill.y !== undefined;
  const hx = (hill.x !== undefined && hill.x !== null) ? hill.x : W / 2;
  const hy = (hill.y !== undefined && hill.y !== null) ? hill.y : H / 2;
  const hr = Math.max(20, (hill.radius !== undefined && hill.radius !== null) ? hill.radius : 92);
  const targetScore = (typeof hill.targetScore === 'number') ? hill.targetScore : 100;
  const nextShiftTick = (typeof hill.nextShiftTick === 'number') ? hill.nextShiftTick : null;
  const ticksToShift = nextShiftTick !== null ? (nextShiftTick - tick) : 1e9;
  let myTeamScore = 0;
  let enemyHillScore = 0;
  if (hill.teamScores) {
    for (const tk in hill.teamScores) {
      const sv = hill.teamScores[tk];
      if (typeof sv !== 'number') continue;
      if (tk === me.team) myTeamScore = sv;
      else if (sv > enemyHillScore) enemyHillScore = sv;
    }
  }

  const enemies = state.enemies || [];
  const allies = state.allies || [];
  const bullets = state.bullets || [];
  const pickups = state.pickups || [];
  const n = rows * cols;

  function hostile(e) {
    if (!e) return false;
    if (e.hp !== undefined && e.hp <= 0) return false;
    if (me.id !== undefined && e.id === me.id) return false;
    if (!friendlyFire && me.team !== undefined && e.team !== undefined && e.team === me.team) return false;
    return true;
  }

  let enemiesInHill = 0;
  let enemiesNearHill = 0;
  let closeEnemies = 0;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dh = Math.hypot(e.x - hx, e.y - hy);
    if (dh < hr + 4) enemiesInHill++;
    if (dh < hr + 125) enemiesNearHill++;
    if (Math.hypot(e.x - me.x, e.y - me.y) < 170) closeEnemies++;
  }
  const retreating = hp <= 32 ||
    (hp <= 62 && closeEnemies >= 2) ||
    (hp <= 72 && closeEnemies >= 3) ||
    (hp <= 80 && closeEnemies >= 4);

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
    memory.said = false;
    memory.lastSayTick = -999;
    memory.saidShift = null;
    memory.hillX = undefined;
    memory.hillY = undefined;
    memory.firstShiftTick = undefined;
  }

  if (tick === 0) resetTransient();
  if (memory.mapIndex !== undefined && memory.mapIndex !== mapIndex) resetTransient();
  if (memory.rulesVersion !== undefined && memory.rulesVersion !== rulesVersion) resetTransient();
  memory.mapIndex = mapIndex;
  memory.rulesVersion = rulesVersion;

  if (memory.firstShiftTick === undefined && nextShiftTick !== null && nextShiftTick > tick) {
    memory.firstShiftTick = nextShiftTick;
  }
  const earlyPhase = memory.firstShiftTick !== undefined && tick < memory.firstShiftTick - 30;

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

  function brickLineClear(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 2) return false;
    const steps = Math.max(1, Math.ceil(len / 6));
    for (let i = 1; i <= steps; i++) {
      const px = x1 + dx * (i / steps);
      const py = y1 + dy * (i / steps);
      const c = Math.floor(px / tile), r = Math.floor(py / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return false;
      const idx = r * cols + c;
      if (blocked[idx]) return tileType[idx] === T_BRICK;
    }
    return false;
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
  const threatRange = bulletSpd * SIM_N * SIM_DT + tankSpeed * SIM_N * SIM_DT + 110;
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (!b) continue;
    if (b.owner === me.id) continue;
    if (me.botId !== undefined && b.botId !== undefined && b.botId === me.botId) continue;
    if (!friendlyFire && me.team !== undefined && b.team !== undefined && b.team === me.team) continue;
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
    if (min2 < 190 * 190) {
      tr.dmg = (b.damage !== undefined && b.damage > 0) ? b.damage : baseDamage;
      threats.push(tr);
    }
  }
  for (let ei = 0; ei < enemies.length; ei++) {
    const e = enemies[ei];
    if (!hostile(e)) continue;
    if (e.cooldown !== undefined && e.cooldown > 0.14) continue;
    const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    if (Math.abs(_normAng(et - toMe)) > 0.16) continue;
    if (Math.hypot(e.x - me.x, e.y - me.y) > threatRange) continue;
    const pb = {
      x: e.x + Math.cos(et) * (tankR + 4),
      y: e.y + Math.sin(et) * (tankR + 4),
      vx: Math.cos(et) * bulletSpd,
      vy: Math.sin(et) * bulletSpd,
      bounces: 0,
      maxBounces: maxBounces,
      damage: baseDamage
    };
    const tr = traceBullet(pb);
    let min2 = 1e12;
    for (let k = 0; k <= SIM_N; k++) {
      if (!tr.al[k]) continue;
      const dx = tr.xs[k] - me.x, dy = tr.ys[k] - me.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < min2) min2 = d2;
    }
    if (min2 < 190 * 190) {
      tr.dmg = baseDamage;
      tr.virtual = true;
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
    if (!hostile(e)) continue;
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
      const missing = Math.max(0, maxHp - hp);
      if (missing <= 0.5) return 0;
      let v = Math.min(missing, maxHp * healRatio) * 0.85;
      if (hp < maxHp * 0.5) v += 14;
      return v;
    }
    if (type === 'shield') return (me.shield || 0) > 0 ? 0 : 22;
    if (type === 'rapid') {
      let rem = 0;
      if (typeof me.rapid === 'number') rem = me.rapid;
      else if (me.rapid) rem = 8;
      if (rem > 1.5) return 0;
      return 18;
    }
    return 0;
  }

  let alliesInHill = 0;

  function tacticalScore(px, py, idx, prevTac) {
    const dSelf = Math.hypot(px - me.x, py - me.y);
    let s = -dSelf * 0.02;
    const dH = Math.hypot(px - hx, py - hy);
    const inside = dH < hr - 5;
    if (hillActive) {
      let hb;
      if (inside) hb = 40;
      else if (dH < hr + 18) hb = 20;
      else hb = Math.max(0, 26 - (dH - hr) * 0.14);
      if (earlyPhase) {
        if (inside) {
          if (enemiesInHill === 0 && enemiesNearHill === 0) hb = 30;
          else if (enemyHillScore >= 45) hb = 34;
          else if (hill.ownerTeam === me.team && !hill.contested) hb = 32;
          else hb = 9;
        } else {
          if (dH < hr + 155) hb += 8;
          if (enemiesInHill > 0) hb += 4;
        }
      } else {
        if (inside) hb = 42;
        if (enemyHillScore >= 60) hb += inside ? 8 : 3;
        if (myTeamScore >= targetScore - 20 && hill.ownerTeam === me.team && !hill.contested) {
          hb += inside ? 6 : 0;
        }
      }
      if (hp <= 32) hb *= 0.08;
      else if (hp < 48) hb *= 0.45;
      else if (hp < 64) hb *= 0.8;
      if (retreating) hb *= 0.35;
      if (alliesInHill >= 2 && hp < 62) hb *= 0.85;
      if (enemyHillScore >= 75) hb += inside ? 8 : 2;
      s += hb;
      if (!retreating && ticksToShift <= 180 && ticksToShift > 0) {
        s -= Math.max(0, dH - hr * 0.45) * 0.055;
      }
    }

    if (tileType[idx] === T_MUD) s -= 1.4;
    else if (tileType[idx] === T_BOOST) s += 0.7;

    const dFac = retreating ? 0.95 : (hp < 55 ? 0.75 : 0.55);
    s -= Math.min(danger[idx] || 0, 16) * dFac;

    let near = 1e9;
    let crowdPen = 0;
    let losCount = 0;
    let losPen = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const dx = e.x - px, dy = e.y - py;
      const d = Math.hypot(dx, dy);
      if (d < near) near = d;
      if (d < 260) crowdPen += (260 - d) * (retreating ? 0.032 : 0.02);
      if (d < 430) {
        if (fastLos(px, py, e.x, e.y)) {
          losCount += 1;
          if (d < 260) losPen += (260 - d) * (retreating ? 0.016 : 0.012);
          const et = e.turretAngle !== undefined ? e.turretAngle : e.angle;
          const toCand = Math.atan2(py - e.y, px - e.x);
          if (Math.abs(_normAng(et - toCand)) < 0.3) losPen += 2.4;
        }
      }
    }
    s -= crowdPen;
    s -= losPen;
    if (near < 130) s -= (130 - near) * (retreating ? 0.38 : 0.22);
    else if (near > 300) s += Math.min(2, (near - 300) * 0.012);
    if (retreating) {
      if (near > 180) s += Math.min(4, (near - 180) * 0.018);
      if (losCount === 0) s += 4.5;
      else if (losCount >= 2) s -= 5;
    }
    if (losCount === 0) s += 1.5;
    else if (losCount === 1) s += 0.9;
    else if (losCount >= 3) s -= (losCount - 2) * 1.2;

    let open = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      if (!circleBlocked(px + Math.cos(a) * 36, py + Math.sin(a) * 36, tankR - 4)) open++;
    }
    if (open < 3) s -= (3 - open) * 3.2;
    s += Math.min(open, 6) * 0.15;

    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (!a) continue;
      const da = Math.hypot(px - a.x, py - a.y);
      if (da < 50) s -= (50 - da) * 0.16;
    }

    if (prevTac) {
      const dprev = Math.hypot(px - prevTac.x, py - prevTac.y);
      if (dprev < 70) s += 2.0;
    }
    return s;
  }

  function pickupScore(p, val, dist, idx, dh) {
    let s = val * 1.15 - dist * 0.03;
    if (hillActive) {
      const hillPull = (retreating && p.type === 'heal') ? 0.03 : 0.09;
      s -= Math.max(0, dh - hr) * hillPull;
    }
    s -= Math.min(danger[idx] || 0, 16) * 0.6;
    let minE = 1e9;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!hostile(e)) continue;
      const de = Math.hypot(e.x - p.x, e.y - p.y);
      if (de < minE) minE = de;
    }
    if (minE < 80) s -= 18;
    else if (minE < 150) s -= 7;
    if (p.type === 'heal' && hp < 50) s += 16;
    if (retreating && p.type === 'heal') s += 12;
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

  function findPath(sx, sy, tx, ty, allowBrick) {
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
    const avoidR = retreating ? 96 : 60;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (blocked[idx]) continue;
        const x = (c + 0.5) * tile, y = (r + 0.5) * tile;
        let h = 0;
        if (zoneActive) {
          const dcz = Math.hypot(x - zx, y - zy);
          if (dcz > zr - 10) h += 7 + (dcz - (zr - 10)) * 0.5;
        }
        h += Math.min(danger[idx] || 0, 8) * 0.85;
        for (let ei = 0; ei < enemies.length; ei++) {
          const e = enemies[ei];
          if (!hostile(e)) continue;
          const dx = e.x - x, dy = e.y - y;
          const d2 = dx * dx + dy * dy;
          if (d2 < avoidR * avoidR) {
            h += (avoidR - Math.sqrt(d2)) * (retreating ? 0.14 : 0.075);
          }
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
        if (closed[ni]) continue;
        const isBlk = blocked[ni] === 1;
        if (isBlk && !(allowBrick && tileType[ni] === T_BRICK)) continue;
        const step = (isBlk ? 4.2 : moveCost[ni]) + hazard[ni];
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
    if (len <= 25 || len > 460) return null;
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
    memory.hillX = hx;
    memory.hillY = hy;

    alliesInHill = 0;
    for (let i = 0; i < allies.length; i++) {
      const a = allies[i];
      if (a && Math.hypot(a.x - hx, a.y - hy) < hr - 2) alliesInHill++;
    }

    const prev = memory.goal;
    const prevTac = (prev && prev.kind === 'tactical') ? prev : null;
    let bestGoal = null;
    let bestScore = -1e9;
    const seen = new Uint8Array(n);

    const addCand = function (x, y) {
      let c = Math.floor(x / tile), r = Math.floor(y / tile);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      let idx = r * cols + c;
      if (blocked[idx]) {
        let bc = -1, br = -1, bd = 1e9;
        for (let dr = -3; dr <= 3; dr++) {
          for (let dc = -3; dc <= 3; dc++) {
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
      if (hillActive) {
        const dCz = Math.hypot(cx - hx, cy - hy);
        const maxD = retreating ? hr + 620 : hr + 180;
        if (dCz > maxD) return;
      }
      const sc = tacticalScore(cx, cy, idx, prevTac);
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: cx, y: cy, kind: 'tactical' };
      }
    };

    if (hillActive) {
      const radii = [0.28, 0.58, 0.84, 1.02];
      const angN = 16;
      for (let ri = 0; ri < radii.length; ri++) {
        const rad = hr * radii[ri];
        for (let k = 0; k < angN; k++) {
          const a = k * (Math.PI * 2 / angN);
          addCand(hx + Math.cos(a) * rad, hy + Math.sin(a) * rad);
        }
      }
      const flankR = [1.3, 1.62];
      for (let ri = 0; ri < flankR.length; ri++) {
        const rad = hr * flankR[ri];
        for (let k = 0; k < 12; k++) {
          const a = k * (Math.PI * 2 / 12);
          addCand(hx + Math.cos(a) * rad, hy + Math.sin(a) * rad);
        }
      }
      addCand(hx, hy);
      if (Math.hypot(me.x - hx, me.y - hy) > hr) {
        const a = Math.atan2(me.y - hy, me.x - hx);
        addCand(hx + Math.cos(a) * (hr - 10), hy + Math.sin(a) * (hr - 10));
      }
    } else {
      addCand(hx, hy);
    }
    if (retreating) {
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6;
        addCand(me.x + Math.cos(a) * 120, me.y + Math.sin(a) * 120);
        addCand(me.x + Math.cos(a) * 220, me.y + Math.sin(a) * 220);
      }
    }

    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (!p || p.x === undefined || p.y === undefined) continue;
      const val = pickupValue(p);
      if (val <= 0.5) continue;
      const ed = Math.hypot(p.x - me.x, p.y - me.y);
      const maxEd = (p.type === 'heal' && hp < 50) ? 620 : 400;
      if (ed > maxEd) continue;
      const dh = Math.hypot(p.x - hx, p.y - hy);
      if (hillActive) {
        let maxDh = hr + 150;
        if (p.type === 'heal' && hp < 50) maxDh = hr + (retreating ? 480 : 300);
        else if (earlyPhase) maxDh = hr + 220;
        if (dh > maxDh) continue;
      }
      const pc = Math.floor(p.x / tile), pr = Math.floor(p.y / tile);
      if (pc < 0 || pc >= cols || pr < 0 || pr >= rows) continue;
      const pidx = pr * cols + pc;
      if (blocked[pidx]) continue;
      let sc = pickupScore(p, val, ed, pidx, dh);
      if (prev && prev.kind === 'pickup' && Math.hypot(prev.x - p.x, prev.y - p.y) < 25) sc += 3;
      if (sc > bestScore) {
        bestScore = sc;
        bestGoal = { x: p.x, y: p.y, kind: 'pickup', ptype: p.type };
      }
    }

    if (!bestGoal) {
      if (hillActive) bestGoal = { x: hx, y: hy, kind: 'hill' };
      else bestGoal = { x: me.x, y: me.y, kind: 'stay' };
    }

    let path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, false);
    if (!path || !path.length) {
      path = findPath(me.x, me.y, bestGoal.x, bestGoal.y, true);
    }
    if ((!path || !path.length) && hillActive) {
      const nb = nearestWalkableCell(Math.floor(hx / tile), Math.floor(hy / tile), 8);
      if (nb) {
        const gx = (nb.c + 0.5) * tile, gy = (nb.r + 0.5) * tile;
        let p2 = findPath(me.x, me.y, gx, gy, false);
        if (!p2 || !p2.length) p2 = findPath(me.x, me.y, gx, gy, true);
        if (p2 && p2.length) {
          path = p2;
          bestGoal = { x: gx, y: gy, kind: 'hill' };
        }
      }
    }
    if (path && path.length) path = smoothPath(path, me.x, me.y);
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
  if (memory.hillX !== undefined &&
      (Math.abs(memory.hillX - hx) > 10 || Math.abs(memory.hillY - hy) > 10)) {
    memory.forceReplan = true;
  }
  if (!memory.goal || !memory.path || memory.forceReplan || tick === 0 ||
      (tick - (memory.planTick || -999)) >= 8) {
    plan();
  }

  let path = memory.path || [];
  let navDesired = me.angle;
  let navDist = 0;
  let currentBrick = null;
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
    const nc = Math.floor(node.x / tile), nr = Math.floor(node.y / tile);
    let nodeBlocked = false, nodeBrick = false;
    if (nc >= 0 && nc < cols && nr >= 0 && nr < rows) {
      const nidx = nr * cols + nc;
      nodeBlocked = blocked[nidx] === 1;
      nodeBrick = nodeBlocked && tileType[nidx] === T_BRICK;
    }
    if (nodeBrick && navDist < 105) {
      currentBrick = { x: node.x, y: node.y };
      navDist = 0;
    }
    if (idx === path.length - 1 && navDist < 8 && memory.goal && memory.goal.kind === 'pickup') {
      memory.forceReplan = true;
    }
  }

  if (!currentBrick && memory.goal && memory.goal.kind === 'pickup') {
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
      const margin = 46;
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
    if (zoneActive) {
      for (let i = 0; i <= SIM_N; i++) {
        const dx = tr.xs[i] - zx, dy = tr.ys[i] - zy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const ex = d - (zr - 4);
        if (ex > maxZoneEx) maxZoneEx = ex;
      }
    }
    let sc = Math.min(minGlobal, 76);
    if (minGlobal < 44) sc -= (44 - minGlobal) * 1.7;
    sc -= expoPen;
    if (maxZoneEx > 0) sc -= maxZoneEx * 5 + 14;
    if (tr.wallAt > 0) sc -= 45 + (SIM_N - tr.wallAt) * 0.8;
    let minEnemy = 1e9;
    for (let ei = 0; ei < enemies.length; ei++) {
      const e = enemies[ei];
      if (!hostile(e)) continue;
      for (let i = 0; i <= SIM_N; i += 2) {
        const dx = tr.xs[i] - e.x, dy = tr.ys[i] - e.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < minEnemy) minEnemy = d;
      }
    }
    if (minEnemy < 90) sc -= (90 - minEnemy) * (retreating ? 0.9 : 0.5);
    if (minEnemy < 46) sc -= (46 - minEnemy) * 1.6;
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
        if (navClear < 38 && best.eval.clear > navClear + 1.5) take = true;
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
  const enemyInfo = [];

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (!hostile(e)) continue;
    const dx = e.x - me.x, dy = e.y - me.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) continue;
    const ehp = e.hp !== undefined ? e.hp : maxHp;
    const emax = e.maxHp || maxHp;
    const eShield = e.shield || 0;
    const targetR = e.radius || tankR || 18;
    const dhe = Math.hypot(e.x - hx, e.y - hy);
    const inHill = dhe < hr + 6;
    const nearHill = dhe < hr + 110;
    let evx = e.vx || 0, evy = e.vy || 0;
    const esp = Math.hypot(evx, evy);
    const maxEv = tankSpeed * boostScale + 2;
    if (esp > maxEv) { evx *= maxEv / esp; evy *= maxEv / esp; }
    const lat = Math.abs(evx * dy - evy * dx) / dist;
    const toMe = Math.atan2(me.y - e.y, me.x - e.x);
    const etA = e.turretAngle !== undefined ? e.turretAngle : e.angle;
    const threat = Math.abs(_normAng(etA - toMe)) < 0.30;
    const lost = Math.max(0, emax - ehp);

    let value = 42 - dist * 0.045 + lost * 0.16;
    if (inHill) value += 28;
    else if (nearHill) value += 7;
    if (inHill && hill.ownerTeam && hill.ownerTeam !== me.team) value += 6;
    if (ehp <= baseDamage) value += 26;
    else if (ehp <= baseDamage * 2) value += 14;
    else if (ehp <= baseDamage * 3) value += 6;
    if (inHill && ehp <= baseDamage * 3) value += 8;
    if (eShield > 0) value -= 6;
    if (e.rapid) value += 3;
    if (threat) value += 10;
    if (threat && (e.cooldown === undefined || e.cooldown <= 0.12)) value += 5;
    if (dist < 150) value += 6;
    if (memory.aimTargetId !== undefined && memory.aimTargetId === e.id) value += 9;

    enemyInfo.push({ e: e, value: value, dist: dist, inHill: inHill });

    const t = interceptTime(e.x, e.y, evx, evy, me.x, me.y);
    let kLead;
    if (t <= 0.30) kLead = 0.98;
    else if (t <= 0.60) kLead = 0.94;
    else kLead = 0.88;
    const tx = e.x + evx * t * kLead;
    const ty = e.y + evy * t * kLead;
    const spreadRaw = (1 - kLead) * lat * t + 55 * t * t + 11;
    const spread = Math.max(0, spreadRaw - targetR * 0.55);
    const p = _clamp(21 / (21 + spread), 0.02, 0.94);
    const clear = (t > 0.02 && t < 1.5 && dist < 580) && bulletClear(me.x, me.y, tx, ty);
    if (clear) {
      const kill = eShield <= 0 && ehp <= baseDamage;
      let score = value * p;
      if (kill) score += 10 * p + 5;
      directOpts.push({
        kind: 'direct', e: e, angle: Math.atan2(ty - me.y, tx - me.x),
        p: p, t: t, dist: dist, score: score, kill: kill, value: value,
        threat: threat, inHill: inHill
      });
    }
    if (!clear || p < 0.28) {
      bankCands.push({
        e: e, value: value, ehp: ehp, eShield: eShield,
        dist: dist, lat: lat, inHill: inHill
      });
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
    if (!(t > 0.05) || t > 1.4) continue;
    const er = bc.e.radius || tankR || 18;
    const spreadRaw = bc.lat * t * 0.2 + 60 * t * t + 15;
    const spread = Math.max(0, spreadRaw - er * 0.45);
    const p = _clamp(21 / (21 + spread), 0.02, 0.9);
    const kill = bc.eShield <= 0 && bc.ehp <= bankDmg;
    if (!kill && p < 0.50) continue;
    let score = bc.value * p * (bankDmg / baseDamage);
    if (kill) score += 10 * p + 5;
    bankOpts.push({
      kind: 'bank', e: bc.e, angle: b.angle, p: p, t: t, dist: bc.dist,
      score: score, kill: kill, value: bc.value, threat: false,
      inHill: bc.inHill, d1: b.d1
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
    memory.aimTargetId = best.e.id;
    aimAngle = best.angle;
    let pMin;
    if (best.kind === 'bank') pMin = best.kill ? 0.28 : 0.50;
    else if (best.kill) pMin = 0.14;
    else if (best.threat && best.dist < 180) pMin = 0.24;
    else if (best.inHill && best.dist < 230) pMin = 0.27;
    else pMin = 0.36;
    const er = best.e.radius || tankR || 18;
    const tol = best.kind === 'bank'
      ? Math.max(0.02, Math.min(0.085, Math.atan2(Math.max(7, er * 0.65), Math.max(60, best.dist))))
      : Math.max(0.028, Math.min(0.115, Math.atan2(er * 0.8, Math.max(70, best.dist))));
    if (ready && best.p >= pMin && Math.abs(_normAng(aimAngle - turretA)) <= tol) {
      fire = true;
    }
  } else {
    memory.aimTargetId = null;
    let aimed = false;
    if (currentBrick) {
      const bd = Math.hypot(currentBrick.x - me.x, currentBrick.y - me.y);
      if (bd < 150 && brickLineClear(me.x, me.y, currentBrick.x, currentBrick.y)) {
        const ang = Math.atan2(currentBrick.y - me.y, currentBrick.x - me.x);
        aimAngle = ang;
        aimed = true;
        if (ready && Math.abs(_normAng(ang - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      enemyInfo.sort(function (a, b) { return b.value - a.value; });
      let brickOpt = null;
      const cn = Math.min(3, enemyInfo.length);
      for (let i = 0; i < cn; i++) {
        const inf = enemyInfo[i];
        if (!inf.inHill && inf.dist > 380) continue;
        const b = findBrickAttack(inf.e);
        if (b && (!brickOpt || b.dist < brickOpt.dist)) brickOpt = b;
      }
      if (brickOpt) {
        aimAngle = brickOpt.angle;
        aimed = true;
        memory.aimTargetId = brickOpt.targetId;
        if (ready && Math.abs(_normAng(brickOpt.angle - turretA)) <= 0.085) fire = true;
      }
    }
    if (!aimed) {
      let tr = null;
      for (let i = 0; i < enemyInfo.length; i++) {
        if (!tr || enemyInfo[i].dist < tr.dist) tr = enemyInfo[i];
      }
      if (tr) aimAngle = Math.atan2(tr.e.y - me.y, tr.e.x - me.x);
      else if (hillActive) aimAngle = Math.atan2(hy - me.y, hx - me.x);
      else aimAngle = me.angle;
    }
  }

  let say;
  const canSay = tick - (memory.lastSayTick === undefined ? -999 : memory.lastSayTick) >= 180;
  if (tick === 1 && !memory.said) {
    memory.said = true;
    say = '侧翼就位，观虎控道具，合火低血';
  } else if (ticksToShift > 0 && ticksToShift <= 180 && nextShiftTick !== null &&
             memory.saidShift !== nextShiftTick) {
    memory.saidShift = nextShiftTick;
    say = '锁圈 转点强占，侧翼先清';
  } else if (canSay && hp < 40 && retreating) {
    say = '退换 我残血撤，补点靠圈';
  } else if (canSay && hillActive && hill.ownerTeam && hill.ownerTeam !== me.team &&
             Math.hypot(me.x - hx, me.y - hy) > hr) {
    say = '合火 先停分再清圈';
  } else if (canSay && best && best.inHill && best.e &&
             (best.e.hp !== undefined ? best.e.hp : maxHp) <= baseDamage * 3) {
    say = '合火 集火圈内低血';
  } else if (canSay && earlyPhase && enemiesInHill >= 2 && hp > 65) {
    say = '观虎 避战收利，等转点';
  }
  if (say) {
    memory.lastSayTick = tick;
    if (say.length > 24) say = say.slice(0, 24);
  }

  const out = {
    move: _clamp(move, -1, 1),
    turn: _clamp(turn, -1, 1),
    aimAngle: aimAngle,
    fire: !!fire
  };
  if (say) out.say = say;
  return out;
}
```