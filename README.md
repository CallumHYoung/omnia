# Omnia

A lobby of doors. Each one leads to a world a friend built, hosted wherever they like, and each world has doors to the others.
Your name and colour come with you.

- **Lobby:** https://callumhyoung.github.io/omnia/
- **Add your world:** https://callumhyoung.github.io/omnia/join.html
- **How worlds connect:** [BUILD.md](BUILD.md)

## Run it here

```bash
npm run dev
```

Opens at http://localhost:4940. Nothing to install beyond Node 22. The lobby, the kit and the starter world all point at each
other locally. `npm test` checks the kit and every file in `worlds/`.

## What's what

| | |
| --- | --- |
| `index.html`, `lobby/` | The lobby: an island that grows a door for each world |
| `kit/omnia.js` | What worlds load to join the network |
| `kit/dock.js` | The Travel and Chat button, works on any page |
| `worlds/*.json` | One file per world. One file each means pull requests never clash. |
| `join.html`, `join.js` | The guide and the form that writes that file |
| `cinema/` | The Picture House: a cinema where everyone sees the same moment |
| `rave/` | The Dome: a rave inside a sphere, with a DJ line |
| `starter/` | A small world to copy. Live as Starter Meadow, and published as the template repo. |
| `tools/` | Checks and builds `worlds.json`, and the local server |
| `omnia.config.json` | Name, public address and repos |

Worlds load the kit from this site, so a push to `kit/` changes every world at once. Keep its functions backwards compatible.

## The Picture House

Anyone inside can add to the queue and use the controls. What shows where depends on where the video comes from:

| Source | On a computer or phone | In a headset |
| --- | --- | --- |
| Link to a video file | Yes | If the site allows it. The queue says "not in VR" when it doesn't. |
| YouTube link | Yes | No. YouTube only plays inside its own web page player. |
| File on your computer | Yes | Yes |
| Shared tab or window | Yes | Yes. This is how to show YouTube to someone in VR. |

Files and shared tabs are streamed from the person sharing, one copy for each viewer, so a big audience needs a good upload
speed. They leave the queue when that person does. `cinema/reel.js` keeps everyone in step and is covered by `npm test`.

The short films in the queue are by the Blender Foundation, CC BY 3.0, played from Wikimedia Commons.

## The Dome

A rave where the whole ceiling is the screen. People line up to DJ. Each DJ plays one video in the room they pick (The Foundry,
Night Carnival or The Deep), then the booth goes to whoever is next. With nobody in line, the house DJ plays three tracks that
the browser makes itself, so there are no music files.

| What the DJ plays | Picture | Lights, lasers and fire |
| --- | --- | --- |
| House track | The room's own | Follow the music exactly |
| Link to a video file | Wrapped around the dome, if the site allows it | Follow the sound, if the site allows it |
| File or shared tab | Wrapped around the dome | Follow the sound |
| YouTube link | Wrapped around the dome | Follow the sound |

YouTube needs one yes. No page may read a YouTube player, so the DJ's browser asks to share the Dome's own tab with itself, and
the lights listen to that. Everyone else is sent the beat and the picture, so only the DJ is asked. Listening works in Chrome and
Edge on a computer. If the DJ can't or says no, anyone there who can may press "Let the lights hear it". With nobody listening,
the video plays on a flat screen and the DJ taps the beat.

| File | What it holds |
| --- | --- |
| `rave/line.js` | Whose turn it is, on top of `cinema/reel.js`. Covered by `npm test`. |
| `rave/ears.js` | Finds the beat, the build and the drop in whatever is playing. Covered by `npm test`. |
| `rave/hear.js` | Listening in on YouTube, and keeping everyone's lights together |
| `rave/show.js`, `rave/rig.js` | Decides when to fire lasers, flames and confetti, and draws them |
| `rave/venues/*.js` | One file per room |
| `rave/wardrobe.js`, `rave/raver.js` | What's in the wardrobe, and how each thing is made. A new item needs a line in both. Covered by `npm test`. |
| `rave/dances.js` | The dances, each a pose for a point in the beat |
| `rave/moves.js` | Jumping, flipping, sliding, sitting, crowd surfing, waving. A pose each, like the dances. |
| `rave/mirror.js` | The little pictures in the wardrobe |
| `rave/fresh.js` | Asks people to refresh when a newer Dome is out, so nobody misses what others are doing |
| `rave/music.js` | The house tracks |

Press O to dress up: 33 costumes, 16 patterns, hats, faces, wings, things to hold and things to stand in, in any colours. Press F or
a number to dance. Outfits stay in the Dome, they don't change how you look in other worlds.

Space jumps, and again in the air flips. C crouches, or slides if you're running. X sits, R crowd surfs, E waves, G cheers. Scroll
out for third person and back in for your own eyes, or press V to switch.

There are bright, fast lights. "Softer flashes" on the way in calms them.

## Looking after it

**Adding a friend:** they open a pull request from the join page. The check confirms the file is valid and the site answers.
Open the link yourself, then merge. Their door appears about a minute later. GitHub asks you to approve the check the first
time someone new opens one.

**Removing a world:** delete its file in `worlds/`.

**After changing `starter/`:**

```bash
git subtree push --prefix starter https://github.com/CallumHYoung/omnia-starter.git main
```

Uses [three.js](https://threejs.org) and [Trystero](https://github.com/dmotz/trystero), both MIT, bundled in `vendor/` folders.
