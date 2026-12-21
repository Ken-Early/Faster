# Faster | The tide race

[Notebook](../README.md) / Design proposal / [Build plan](prototype.md)

Volunteer crews race improvised amphibious machines around a coastal power station during its annual open day. The tide turns between laps. A channel that helped you overtake on lap one can cost you the lead on lap two.

## Art direction

**Modern, high-quality 3D graphics with an edgy, inked comic-book style.** Apply this direction across vehicles, environments, effects and interface art.

For the first visual test, pair detailed vehicle models and dynamic lighting with bold silhouette lines, angular shadow shapes and selective crosshatching. Try tapered ink strokes in spray and skid trails. Keep distant scenery quieter so rivals and route signs stand out at speed.

## Scope

**Audience and scope.** Start on PC with one keyboard or gamepad for solo play, and two pads or keyboard plus pad for local competition. Build one polished three-minute event for four racers, filling vacant places with bots. Make rematches immediate. Defer online play, persistent damage, progression, replays and additional courses until the fork produces interesting races.

## From the evidence to a decision

| Finding from the [field notes](research.md) | Design choice | Check during play |
| --- | --- | --- |
| Open shoulders and manual recovery invite experiments. | Put two legal paths between common gates. Let drivers leave both. | Players try the channel without asking if it invalidates the lap. |
| Momentum can outlast the turn input. | Give both machines the same controls and different lateral grip. | A player can describe when to start turning each machine. |
| Wakes and dust communicate surface changes. | Show the current with streaming foam and direction arrows, then change the sound on entry. | A muted player predicts which way the water flows. |
| Local racing makes mistakes social. | Keep both views live through the finish and show where the lead changed. | The trailing player can finish and request a rematch. |

## First event — Breakwater Works

Block out a clockwise circuit around a central pump tower. Distances below follow the long route. Keep the tower visible above the inside of the loop. The outside horizon is open sea.

| Distance | Encounter | What the player learns |
| --- | --- | --- |
| 0–180 m | Four-wide starting apron narrows into a broad right around stacked floats. Gate A at the exit. | Make contact without losing the race. |
| 180–340 m | Straight approach with a large illuminated flow arrow and distance signs. Gate B spans the road before it splits. | Choose a line while there is still room to change lanes. |
| 340–660 m | Left rises onto a dry 320 m seawall with a sweeping bend. Right drops through a 245 m sluice with two offset buoys and cross-slope banks. | Trade predictable grip for a shorter trip with current and drift. Buoys flex on impact. |
| 660–820 m | Branches converge nearly parallel. Gate C covers the full merge. A broad runoff leads to a tight right. | A fast exit needs early braking. Leave room for the other racer. |
| 820–1,080 m | Gate D precedes a shallow crest and the home straight. Keep the finish visible before takeoff. | Spend saved thrust or line up a clean landing. |

Use a 14 m main road, 10 m branches and a 22 m merge as starting widths. Place the fork cue at least 100 m before commitment. Greenhouse glass, faded marine paint and oversized inflatable safety gear give the venue a handmade look. Use bespoke silhouettes, signage, lettering, sound and music.

**Tide rule.** Each racer's first and third passages get following flow, the second gets opposing flow. Treat the sluice as a powered lane with a personal current assist or resistance. This is an arcade rule. Show it per viewport, so a lapped player never gets another player's forecast. Shared world signs mark the split with fixed road and wave symbols. Draw the directional arrow and moving foam per camera. Lock the modifier at B until C. Never reverse a force mid-crossing.

## Machines and controls

| Machine | Shape and sound | Advantage | Cost |
| --- | --- | --- | --- |
| Spindle | Narrow turbine trike on folding pontoons, high motor whine | Precise on pavement, fast after the crest | Loses speed entering water |
| Bellows | Wide rescue sled with a visible fabric skirt, low fan pulse | Holds speed through chop and carries a slide | Needs an early turn on the seawall |

Steer with A/D or left stick, accelerate with W or right trigger, brake with S or left trigger. Hold brake below walking speed for 0.4 s to reverse. Space or south face button spends a thrust charge. Hold R or north face button for 0.5 s to recover. Escape or Menu pauses both players. Offer rebinding, dead-zone options, reduced shake and independent audio levels.

Start with one thrust charge, capacity two. Earn one for a clean B–C passage on either branch. A collision with a fixed barrier above 5 m/s normal speed or a recovery cancels that award. Rival contact does not. Show a filled ring when eligible and briefly explain any lost award. A player deciding whether to boost before B knows if there is space to earn another charge.

## Screen and sound flow

1. **Dock.** Join a seat, pick a machine and choose a distinguishing pattern. Allow duplicate machines. Display the next flow sequence with words and arrows.
2. **Grid.** Show a skippable overhead demonstration of both legal routes, then a three-beat start. Ignore movement until green. Keep pause available.
3. **Race.** Use horizontal split for two players. Each view gets a bottom progress strip with four gate ticks, ordinal position, lap, thrust cells and a temporary forecast above the fork. Show the next gate direction after leaving the road. Pair every color with shape or text.
4. **Finish.** Hand finishers to autopilot with collisions disabled. Show their time while keeping the unfinished player's view intact. End when all finish or 30 seconds after the first human finishes. Mark unfinished entries DNF, ordered by progress.
5. **Results.** Report placement, time, branch choices and B–C splits by lap. Highlight a lead change only when the timing data supports it. Default to rematch with seats preserved. Both humans confirm before restarting.

Keep the horizon stable. Let the chassis roll and the camera follow heading gradually. Shorten the boom near walls. Duck the motor briefly for the flow cue. Use a buoy bell for gate credit and a sputter for empty thrust. Reserve dry public-address humor for results, with captions and a mute option. Example after repeated recoveries — “The tow crew has voted you employee of the month.”

## After the first playtest

If the two machines demand different lines and people voluntarily rematch, build a second venue around a wind-driven causeway. Only then test a short points series. If most players miss the fork cue, spend the next iteration on sightlines and forecast timing. More courses will repeat the same problem.
