# Momiji Mayhem (もみじ町のいたずら)

It is a lovely morning in a small Japanese town, and you are a horrible monkey. Or a horrible raccoon.
A slapstick homage to *Untitled Goose Game* that runs in your web browser.

![Title screen](docs/title.jpg)

| | |
| --- | --- |
| ![A shopper slips on something the monkey left behind](docs/slip.jpg) | ![The raccoon has stolen the town bus](docs/bus.jpg) |
| ![Riding on the priest's head](docs/ride.jpg) | ![A tug of war with the fishmonger while the police officer closes in](docs/chase.jpg) |

## Play it on a Mac

Download this repo (green **Code** button, then **Download ZIP**), unzip it, and double-click **`index.html`**.
There is nothing to install. The whole game is in `game.js`, and all the sound is made live in the browser.

## Controls

| | |
| --- | --- |
| **W A S D** | Move |
| **Shift** / **C** | Run / sneak |
| **Space** | Jump, climb, leap onto somebody's head |
| **E** or **click** | Grab, use, steal a hat, get in the bus |
| **Hold click, let go** | Throw at whatever the mouse is pointing at (right-click or **F** work too) |
| **R** | Eat, tear up, wash, pull trousers down |
| **Q** | Screech (monkey) or hiss (raccoon). Honk, in the bus |
| **Hold Z** | Pee, aimed with the mouse |
| **X** | Poop |
| **T** | Slap your bottom at them |
| **Tab** / **H** / **M** | Notebook / hint / map |
| **/** / **Esc** | All the controls / pause. **Esc** also closes whatever is open |
| **Scroll**, **[ ]** | Zoom, turn the camera |

## What you can do to these people

Eight residents each have a mood bar, a list of pranks and a breaking point. Push somebody all the way and
their day is officially ruined, which the evening paper reports, with photographs.

* **Leave something where they walk.** They slip, go over backwards, and lose their hat, shopping and dignity.
* **Pee on them.** Or on the vending machine, the grill, or in Grandpa's hot spring while he is in it.
* **Steal the town bus** and drive it through the fish stall, with a passenger aboard.
* **Ride on their heads** with your hands over their eyes and steer them into walls.
* **Take** the priest's hat, Mr. Suzuki's toupee, Grandma's glasses, everybody's trousers.
* **Throw** anything you can lift. A fish slaps, an octopus sticks to the face, a bucket fits a head, a beehive is a beehive.
* **Tug of war**, dominoes of people, fireworks on the dango grill, and paper screens nobody has punched a hole in yet.

Getting away with it is the other half. People stop and look over their shoulder, and you have a moment to
freeze. When they lunge, sidestep and they land on their face. If you are carried off, mash Space to wriggle out.

## The two animals

| | Kiki, the macaque | Doro, the raccoon |
| --- | --- | --- |
| Good at | Speed, climbing anything, long throws, a screech that makes people drop things, soaking in the hot spring | Going unnoticed, drains, fence gaps, tearing things up, dragging heavy loot, tug of war, rummaging in bins |
| Bad at | Being quiet, dragging heavy things, small spaces | Climbing, throwing, outrunning anyone |

## Ways to play

* **Ruin Everyone's Day:** every resident's list, at your own pace, in any season. Sixteen pranks unlock the big one. A list of extra stunts, different for each animal, is for showing off.
* **Mayhem Rush:** five minutes, random lists, a high score.
* **Daily Mischief:** the same season and list for everybody on a given day.

There are hats to unlock, 40 or so different things to collect, and a gentler or sharper-eyed town in Settings.

## For tinkerers

```bash
npm install
npm run dev      # rebuilds as you edit and serves the page
npm run build    # writes the minified game.js
npm test         # about a minute, needs Playwright and Chromium
```

`npm test` performs 48 pranks with simulated keys and mouse, clicks through the real page and plays it,
checks every place residents walk to can be reached, checks every button fits in a small window and every menu can be closed, and lets
random-input bots loose for nine minutes of town time.

Plain JavaScript and [three.js](https://threejs.org), bundled by esbuild into one classic script so it works from a double-click.

* `src/render` drawing, geometry, camera, particles
* `src/rig` the animals' and people's bodies: walking, reaching, springs, ragdolls, clothes
* `src/actors` the player, and how residents see, think and react
* `src/world` the town, the bus, things to grab and things to break
* `src/game` pranks, scoring, the newspaper
* `src/audio` synthesised sound effects, voices and music
* `src/ui` notebook, prompts and menus
