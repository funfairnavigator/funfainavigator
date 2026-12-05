# FunFair Navigator (CSC508 Data Structure)
Explore, Navigate, Manage. A funfair navigation app built on a **weighted undirected graph**
(adjacency list, BFS, DFS, Dijkstra written by hand in JavaScript), with an interactive Phaser map.

## Run it
1. Install Node.js LTS (v22.13 or newer): https://nodejs.org
2. Unzip, then in VS Code use **File → Open Folder** and pick the **FunFairNavigator** folder (the one that contains `package.json`).
3. **Terminal → New Terminal**, then run:
   - `npm install` (downloads Express, bcryptjs, sessions **and Phaser**. Needs internet once.)
   - `npm run db:init` (creates the SQLite database. **It also RESETS it.**)
   - `npm start`, then open http://localhost:3000

## Commands
| Command | What it does |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start and auto-restart on file changes |
| `npm run db:init` | Delete and recreate the SQLite database with seed data |
| `npm run demo` | Print graph, BFS, DFS, Dijkstra in the terminal |
| `npm test` | Run all automated tests (51 tests) |

## Users
| Role | How | What they can do |
|---|---|---|
| Visitor | *Explore as visitor* (no login) | Choose a character and type its name, explore the map, search, navigate. Never sees staff-only places or paths. |
| Administrator | `admin` / `Admin@123` | Everything a visitor can, plus staff-only places, Dashboard, Map Builder and Graph Lab |

Staff accounts were removed: the seed users `staff1`/`staff2` still exist in the database but the server refuses their login.

## Pages
| Page | Who | What |
|---|---|---|
| `index.html` | everyone | Animated welcome screen, settings (sound, music volume, day/night) |
| `explore.html` | everyone | Interactive map, character picker, attraction cards, live navigation, character dialogue, day/night, music |
| `login.html` | admin | Administrator login |
| `dashboard.html` | admin | Graph statistics, closed paths (reopen), connections per location, location status, admin accounts |
| `map-builder.html` | admin | Edit the graph visually: add, move, edit and **remove** vertices and edges, close/reopen paths |
| `graph-lab.html` | admin | BFS / DFS / Dijkstra visualiser with queue, stack, heap and distance tables |

## How the graph drives everything
1. Locations (**vertices**) and paths (**edges**) are stored in SQLite (`locations`, `paths`).
2. On every request `graphService.loadGraph()` reads them and builds the **adjacency list** (`Map` of arrays) in `src/graph/Graph.js`.
3. Admin edits always go through the Graph class first (`addVertex`, `addEdge`, `updateEdge`, `disableEdge`, `removeVertex`, `removeEdge`),
   which rejects duplicates, self-loops and non-positive distances. Only then is the change saved to SQLite.
4. Routes come from `dijkstra()` with the user's role from the session, so visitors never get staff-only places or paths.
5. The map draws one building per vertex and one path per edge. The character follows the returned vertex sequence edge by edge
   (`public/js/map/navigator.js`), at a speed in metres per second so long edges take longer.
6. While walking, the page polls `/api/graph/version`. If a path on the route closes, Dijkstra runs again:
   the character finishes its current edge (or turns back if that edge itself closed) and then follows the new route.

## Character dialogue (speech bubbles)
| When | Line |
|---|---|
| Walked an edge ≤ 20 m | "Nice, that was quick!" |
| Walked an edge of 25–35 m | "Just a short stroll." |
| Walked an edge ≥ 40 m | "Wow, this path is so long..." / "My legs are tired already!" |
| Route ≥ 100 m at the start | "Whoa, that's a long way to go!" (otherwise "Let's go!") |
| 50 % of the route walked | "Halfway there!" |
| One edge left | "Almost there!" |
| Arrived | "I made it! YEAY !" |
| A path on the route closes | "Oh no, the path is closed! Finding another way..." |
| New route is longer | "Ugh, detour. That's X m longer." (X is calculated from the old and new route) |
| No route at all | "Hmm, I can't reach there from here." |
| Passing or reaching a closed location | "This attraction is closed today." |

Important lines (closures, arrival) are never interrupted by small ones; at high animation speed some edge lines are skipped.

## Live demo script (about 8 minutes)
1. **Visitor:** Explore as visitor → pick a character → type a name → click the Ferris Wheel → *Navigate here*.
   Show the route, distance, time and the speech bubbles. Zoom with the wheel, use the mini map, press the moon button for night mode.
2. **Access control:** the visitor's destination list has no Inventory Warehouse (H).
3. **Admin route A → H:** log in as `admin`, open the map, set location to A, navigate to H: **A → B → E → H, 70 m**.
4. **Live re-route:** navigate A → H again and press *Demo: close the next path* while walking. The character says
   "Oh no, the path is closed!..." then "Ugh, detour...", and the panel shows the original and updated routes.
5. **Map Builder:** *Add location* → click the grass → ID **K**, *Haunted House*, connect to **J** with **20 m**. It appears at once.
   Try a negative distance: refused by `addEdge()`. Choose **Remove** and click K: `removeVertex()` deletes it with its path.
6. **Path closure:** select edge B–E → *Close path*. Navigate A → H: **A → D → E → H, 80 m**. Reopen it from the Dashboard.
7. **Graph Lab:** BFS from A (queue), DFS (stack and backtracking), Dijkstra A → H (heap, distance and previous tables).

Reset everything afterwards with `npm run db:init`.

## Project structure
```
server.js                        routes, page guards, serves Phaser from node_modules
src/graph/Graph.js               the Graph class (adjacency list)
src/algorithms/                  bfs.js, dfs.js, dijkstra.js (record every step for the Lab)
src/services/graphService.js     load graph + vertex/edge changes through the Graph class
src/routes/                      auth, graph, locations, paths, dashboard, users, settings
src/middleware/                  auth (roles), errors (GraphError → HTTP status)
public/js/common.js              API helper, toasts, sounds, background music, settings
public/js/map/art.js             original procedural art: buildings, characters, decorations
public/js/map/navigator.js       RouteWalker: Dijkstra path → smooth edge-by-edge movement
public/js/map/scene.js           Phaser scene: world, camera, mini map, NPCs, speech bubbles, night mode, builder tools
public/js/explore.js             map page: navigation, re-routing, dialogue rules, character picker
tests/                           graph.test.js, api.test.js, phase3to5.test.js, navigator.test.js, TEST-CASES.md
```
The inventory tables (`items`, `inventory_stock`, `stock_transactions`, `restock_missions`) are still in the database schema,
but the inventory, warehouse and mission features were removed from the application.

## Assets and licences
- All buildings, characters, decorations and icons are **original**, drawn in code (`art.js`, `icons.js`). No third-party images.
- Sound effects and the background carnival waltz are **original**, generated live with the Web Audio API (no audio files).
- Phaser 3 (MIT licence), Express (MIT), bcryptjs (MIT), express-session (MIT), dotenv (BSD-2).
- Fonts: Fredoka and Nunito from Google Fonts (SIL Open Font Licence). Without internet the app falls back to system fonts.

## Troubleshooting
| Problem | Fix |
|---|---|
| `Could not read package.json` | The terminal is in the wrong folder. Run `cd FunFairNavigator` or open that folder in VS Code. |
| Map says *Phaser did not load* | Run `npm install` again (it downloads Phaser into `node_modules`). With internet, a CDN copy is used as a fallback. |
| No background music | Browsers only allow sound after your first click on the page. Check the music and sound buttons on the map. |
| `Database is empty. Run: npm run db:init` | Run that command once. |
| `EADDRINUSE: port 3000` | Another server is running. Close the other terminal or set `PORT=3001` in `.env`. |
| Character starts at an odd place | Your last location is remembered per browser. Use *I am here* on any attraction card. |
