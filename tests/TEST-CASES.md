# Test cases and results

Run them yourself with `npm test`. Record **your own** run in the report (date, Node version, result).

Last run while building: **51 of 51 passed** (4 December 2026, Node 22).
That run used small stand-ins for the npm packages (the build machine had no internet), so re-run on your laptop after `npm install`.

Each description states the input and the expected result. Actual result = what the test observed (it only passes if it matches).

## Graph data structure (tests/graph.test.js)

| Test ID | Description: input → expected result | Actual result | Pass/Fail |
|---|---|---|---|
| T01 | initial graph has 10 vertices and 14 edges | As expected | Pass |
| T02 | duplicate vertex is rejected | As expected | Pass |
| T03 | duplicate edge is rejected in both directions | As expected | Pass |
| T04 | self-loop is rejected | As expected | Pass |
| T05 | zero or negative weights are rejected | As expected | Pass |
| T06 | edge to an unknown vertex is rejected | As expected | Pass |
| T07 | edges are bidirectional in the adjacency list | As expected | Pass |
| T08 | removing a vertex removes its edges | As expected | Pass |
| T09 | BFS order from A | As expected | Pass |
| T10 | DFS order from A | As expected | Pass |
| T11 | Dijkstra A→H for staff is A→B→E→H = 70 m | As expected | Pass |
| T12 | closing B–E forces an alternative route of 80 m | As expected | Pass |
| T13 | visitors cannot reach the staff-only warehouse | As expected | Pass |
| T14 | unreachable destination is reported, not crashed | As expected | Pass |
| T15 | start equal to destination gives distance 0 | As expected | Pass |
| T16 | staff and visitor routes to the exit differ | As expected | Pass |
| T17 | connectivity detects a disconnected graph | As expected | Pass |
| T18 | calculatePathDistance respects roles | As expected | Pass |
| T19 | validateGraph passes on a healthy graph | As expected | Pass |

## Login, roles and access control (tests/api.test.js)

| Test ID | Description: input → expected result | Actual result | Pass/Fail |
|---|---|---|---|
| T20 | correct admin login succeeds | As expected | Pass |
| T21 | wrong password is rejected with 401 | As expected | Pass |
| T22 | staff accounts can no longer log in (403) | As expected | Pass |
| T23 | dashboard stats need a login (401 for visitors) | As expected | Pass |
| T24 | admin reads dashboard stats with correct graph numbers | As expected | Pass |
| T25 | user management: admin only, never returns password hashes | As expected | Pass |
| T26 | visitor route to the warehouse is blocked, admin route is 70 m | As expected | Pass |
| T27 | visitors never receive the staff-only warehouse in location data | As expected | Pass |
| T28 | dashboard page redirects visitors to the login page | As expected | Pass |
| T29 | logout ends the session | As expected | Pass |
| T30 | admin creates another admin account; duplicate username rejected; new account can log in | As expected | Pass |
| T31 | disabled account cannot log in | As expected | Pass |

## Map Builder, re-routing, Graph Lab, settings (tests/phase3to5.test.js)

| Test ID | Description: input → expected result | Actual result | Pass/Fail |
|---|---|---|---|
| P01 | only admin can add vertices (visitor gets 401) | As expected | Pass |
| P02 | Lab returns real BFS/DFS/Dijkstra steps (admin only) | As expected | Pass |
| P03 | admin adds Haunted House K and edge J–K 20 m; it is routable at once | As expected | Pass |
| P04 | invalid edges are rejected: duplicate (either direction), self-loop, negative, unknown vertex | As expected | Pass |
| P05 | closing B–E re-routes A→H from A-B-E-H (70) to A-D-E-H (80); reopening restores it | As expected | Pass |
| P06 | updating an edge weight changes the shortest path; bad weight rejected | As expected | Pass |
| P07 | unreachable destination: removing J–K makes K unreachable | As expected | Pass |
| P08 | removeVertex: a newly added location with a path is deleted together with its edges | As expected | Pass |
| P09 | removeVertex also works for a seeded location (G) and removes its 2 edges | As expected | Pass |
| P10 | moving a building updates its coordinates in the database | As expected | Pass |
| P11 | settings: avatar preference is saved in the database for the admin | As expected | Pass |
| P12 | pages: dashboard, map builder and graph lab need an admin; removed pages are gone | As expected | Pass |

## Character navigation logic (tests/navigator.test.js)

| Test ID | Description: input → expected result | Actual result | Pass/Fail |
|---|---|---|---|
| N1 | buildRoute converts the Dijkstra path A-B-E-H into points and edge weights | As expected | Pass |
| N2 | the walker follows every edge in order and reports each arrival | As expected | Pass |
| N3 | pause stops movement, resume continues, speed changes apply | As expected | Pass |
| N4 | skip jumps to the destination but still reports every vertex | As expected | Pass |
| N5 | start equals destination: the walker is immediately done | As expected | Pass |
| N6 | a path ahead closes: finish the current edge, then follow the new route (no teleport) | As expected | Pass |
| N7 | the edge being walked closes: turn back to the previous vertex, then re-route | As expected | Pass |
| N8 | invalid routes are rejected | As expected | Pass |

## Manual / browser tests (not automated)

Run these by hand during the demo rehearsal and fill in the last two columns.

| Test ID | Description: input → expected result | Actual result | Pass/Fail |
|---|---|---|---|
| M1 | Zoom buttons, mouse wheel and pinch → zoom % changes, character keeps walking | | |
| M2 | Drag the map while walking → camera pans, camera follow turns off, walking continues | | |
| M3 | Mini map click → camera jumps there | | |
| M4 | Visitor clicks a building → card shows ID, category, status, distance and walking time | | |
| M5 | Navigate A → J as visitor → character walks A-B-E-F-I-J along the paths, never through buildings | | |
| M6 | Character picker: press Enter the funfair with an empty name → error, picker stays open; type a name → it shows above the character | | |
| M7 | Dialogue: route A → J shows "Whoa, that's a long way to go!", edge lines, "Halfway there!", "Almost there!", "I made it! YEAY !" | | |
| M8 | Admin: Demo: close the next path while walking → "Oh no, the path is closed!..." then "Ugh, detour. That's X m longer.", character never crosses the closed path | | |
| M9 | Navigate to a location set to closed in the Map Builder → "This attraction is closed today." | | |
| M10 | Moon button → smooth change to night (lamps, buildings, Ferris wheel and paths glow); sun button → back to day; choice kept after refresh | | |
| M11 | First click on the map → background music starts; music button turns it off and on; sound button mutes everything | | |
| M12 | Map Builder: Remove tool → click a new location → confirm → it disappears with its paths; Delete key does the same for the selected item | | |
| M13 | Map Builder: drag a building, refresh the page → it stays in the new place | | |
| M14 | Staff account (staff1) on the login page → "Only administrator accounts can log in." | | |
| M15 | Phone-width browser (F12 device mode) → panels stack at the bottom, map still usable | | |
