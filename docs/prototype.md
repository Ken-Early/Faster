# Faster | Implementation and validation

[Notebook](../README.md) / [Event brief](design.md) / Prototype

All values are proposed for testing. Use meters, seconds and a 60 Hz fixed simulation. Interpolate rendering independently. Keep one simulation for both cameras.

## Build order

| Step | Deliverable | Exit test |
| --- | --- | --- |
| 1. Driving pad | One rigid chassis, ground probes, input display, paved oval, water strip and recovery button | Both machines brake, reverse, slide, land and recover on keyboard and pad. |
| 2. Timed fork | B–C blockout, two surfaces, flow forecast, event logger | Run both machines down each branch in both flow directions. Record the eight baseline times without thrust. |
| 3. Whole lap | Course gates, ranking, three laps, clock, thrust award, finish and restart | Automated gate tests below pass. A solo run reaches results and restarts with clean state. |
| 4. Competition | Three bots, contact, two seats, two cameras and audio mix | Complete ten races without a stuck bot or wrong-seat input. Pause and disconnect a pad mid-turn. |
| 5. Readability | Distinct silhouettes, surface effects, signs, captions and results splits | Run the blind playtest below before adding content. |

## Handling model

Start with four suspension probes on a single body. Apply spring force proportional to compression and damping opposite compression velocity. Clamp support to nonnegative values. On water, use probe depth below the water plane for buoyancy. Blend surface coefficients over 0.25 s at the shoreline. Let pitch and roll respond to uneven support. Disable drive and lateral grip while airborne.

| Initial parameter | Spindle | Bellows |
| --- | ---: | ---: |
| Paved speed target, m/s | 31 | 28 |
| Still-water target, m/s | 19 | 24 |
| Forward acceleration, m/s² | 10 | 8 |
| Brake deceleration, m/s² | 16 | 14 |
| Lateral slip half-life on pavement, s | 0.10 | 0.24 |
| Lateral slip half-life in water, s | 0.32 | 0.42 |
| Full steering yaw at 15 m/s, degrees/s | 88 | 72 |

Each tick, project velocity onto the support plane. Subtract the water current before calculating forward and sideways speeds. Approach the throttle target by at most acceleration × dt. Coast toward zero at 2 m/s² with no input. Brake takes priority. Limit reverse to 6 m/s. Multiply sideways speed by 2^(-dt / halfLife). Apply the change as an impulse, preserving vertical motion. Rotate the body independently of travel so a turn leaves sideways velocity. Ramp steering from zero at rest to full at 5 m/s, then taper from full at 15 m/s to 60% at 30 m/s. Invert steering in reverse.

Thrust consumes one charge on a fresh press while supported and moving forward. Add 8 m/s immediately and raise the speed target by 8 m/s for 0.8 s. Ignore repeat presses during the pulse. Cancel on recovery. Use a current of ±5 m/s along the local channel tangent. Avoid applying current twice when converting back to world velocity.

### Sanity check before building scenery

Estimates use length divided by target speed. They exclude turns, entry transitions, acceleration, contact and thrust.

| Machine | Dry 320 m | Following 245 m | Opposing 245 m |
| --- | ---: | ---: | ---: |
| Spindle | 10.32 s | 10.21 s | 17.50 s |
| Bellows | 11.43 s | 8.45 s | 12.89 s |

Spindle's following-flow advantage is only 0.11 s. A single correction could erase it. Bellows saves almost three seconds in following flow but loses about 1.46 s against it. If measured times leave Spindle no reason to use water, raise its water target first. If Bellows dominates the entire race, adjust its dry acceleration before weakening its distinctive water performance. Change one variable per batch and retain the previous run log.

## Race state and content

| Record | Required data |
| --- | --- |
| Course | Stable ID and revision, grid transforms, directed gates A/B/C/D/finish, branch splines, legal widths, flow volumes, runoff boundaries, safe reset transforms |
| Machine | ID, collider dimensions, support probe positions, handling table, audio and visual references |
| Session | Course revision, seed, seat bindings, bot difficulty, phase, simulation tick, first human finish tick |
| Racer | ID, machine, completed laps, expected gate, branch, locked flow, B entry tick, clean flag, charges, last safe pose, finish tick, accumulated splits |

**Progress.** Grid starts on lap 1 expecting A. Accept only forward crossings of the expected gate inside its bounds, using the swept segment between ticks. B opens a timed section. Record the branch at its entrance. Both paths lead to C. Require a branch entrance before C and use solid terrain between paths to prevent cutting across the island. Close the split and pay at most one award at C. D arms the finish. The third valid finish locks the result. Interpolate crossing time within the tick for close finishes, then use stable racer ID for exact ties.

**Ranking.** Sort finishers by time. For active racers compare completed laps, ordered gates passed, then normalized distance along the current segment. Both branches span the same progress interval. Project only onto nearby samples of the chosen branch. Never infer a gate crossing from nearest-point distance. If the leader at B differs from the leader at C for the same lap, the results can report a change across that sector.

**Recovery.** Cache a safe pose on supported, upright road inside the current segment. On request, inversion for two seconds or leaving the playable area, place the racer at the last safe pose facing the route tangent, with zero speed and one second of contact immunity. Fall back to the last gate's exit pad or the grid. If returned before the branch entrance clear the branch choice. Preserve gate credit, elapsed time, charges and locked flow. Never grant a clean split for a recovery inside B–C.

**Bots.** At B compare estimated branch times using the same current and machine stats as humans. Add a small seeded preference per bot and freeze the choice through C. Follow a target 5–18 m ahead as speed rises. Reduce target speed before sharp bends. Offset laterally only within legal width to pass. Use thrust on clear straights. If progress stalls for three seconds, request normal recovery. Log each intervention.

**Input and camera.** Route each device to one seat. On disconnect pause and offer reassignment. Start the chase camera 6 m behind and 2.8 m above the body, looking 8 m ahead. Sweep a sphere to shorten the boom against obstructions. Smooth yaw over 0.18 s and snap after recovery. Test the crest and merge in each viewport.

## Verification

**Art direction check.** Capture the same pass through the fork in full screen and split screen. Review at racing speed for flickering ink lines, shadows that hide the road edge and spray that obscures rivals. Check that the vehicle silhouette and flow arrow remain readable in both views.

| Test | Pass condition |
| --- | --- |
| Start → finish → A → B → D → finish | No lap credited. C still expected. |
| B → channel → reverse through B → C → reverse through C | One split, at most one charge, D expected. |
| Reset between B and C with one charge | Same tick clock continues, no free charge, no forward teleport, no clean award. |
| Two players enter the channel on different laps | Each sees and receives the correct current. Neither player's forecast changes the other. |
| Two racers reach the finish in one tick | Earlier interpolated crossing wins regardless of update order. |
| Pause during thrust, resume, then rematch | Pause freezes the pulse and clock. Rematch clears all old splits, effects and timers. |
| Replay identical tick inputs at 30 and 120 render frames/s | Same gate order and split times within one simulation tick on the same machine. |

Log one row per gate, branch choice, impact, thrust, reset and finish. Include build, seed, racer, tick, lap, event, branch, flow, speed, charges and clean eligibility. Store locally. Compare median clean sector times over five runs per combination and count failed runs separately.

**First playtest.** Recruit three pairs. Give each pair one uncoached race, then swap machines and repeat. Ask each driver which way the current will flow before the second fork and why they chose their route. Record missed gates, resets, first-lap time and unprompted rematch requests. Aim for five of six drivers finishing unaided, four predicting flow correctly and two pairs asking for another race. Treat these as iteration signals from a small group. If players understand flow but always take the same route, tune travel times. If they cannot explain flow, fix the forecast first.
