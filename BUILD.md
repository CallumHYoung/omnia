# Building a world for Omnia

Omnia is a network of web pages that friends build and walk between. The lobby has a door for each one. A world can be a 3D
place, a 2D game, a drawing board, a page of text, anything a browser can open. This file is the whole contract. You can
paste it into a coding agent.

## What every world must do

1. Run from one public `https://` address, with nothing to install and no sign-in.
2. Let people in: use the name and colour they arrive with, and skip title screens when they come through a portal.
3. Let people out: at least one way to another world that a visitor finds within a minute.

Everything else is up to you.

## The quickest way: one line

Add this to any page. It puts a small Travel and Chat button in the corner, and the page is connected.

```html
<script type="module" src="https://callumhyoung.github.io/omnia/kit/dock.js"></script>
```

Add `data-corner="top-right"` (or any other corner) to move it.

## The kit

```js
import { join } from 'https://callumhyoung.github.io/omnia/kit/omnia.js';
import { mountDock } from 'https://callumhyoung.github.io/omnia/kit/dock.js';

const omnia = await join();
mountDock(omnia); // optional, the same button as above
```

It is a plain ES module: no build step, no account, no key. With a bundler, mark the address as external or load it with
`await import(/* @vite-ignore */ url)`. `join()` never throws. If the network is down you get a lobby link and no other people.

### Who is here

| | |
| --- | --- |
| `omnia.me` | `{ name, color }` of the visitor. `color` is always `#rrggbb`. |
| `omnia.setMe({ name, color })` | Change either. It is remembered and follows them through portals. |
| `omnia.arrived` | `true` if they came through a portal. |
| `omnia.from` | The world they came from, or `null`. |
| `omnia.speed` | The speed they arrived with, or `null`. Set it to a number to pass it on. |

### Where they can go

| | |
| --- | --- |
| `omnia.worlds` | Every other world: `{ id, title, author, description, url, color, image }`. Includes the lobby. |
| `omnia.lobby` | The lobby's entry. |
| `omnia.world` | This world's entry. `unlisted` is `true` until you have a door. |
| `omnia.travel(world)` | Leave. Takes a world, an id such as `'lobby'`, or a full address. |
| `omnia.count(id)` | How many people are in that world now. |

### Doing things together

| | |
| --- | --- |
| `omnia.set({ x, y })` | Share your state with people in this world. Call it as often as you like, it is sent 12 times a second at most. |
| `omnia.here` | A `Map` of the other people in this world: `id -> { id, name, color, state }`. |
| `omnia.say(text)` | Chat to people in this world. |
| `omnia.send(data, id)` | Send any JSON, such as a dropped item or a drum hit. Arrives as a `message` event. Leave out `id` to reach everyone here. |
| `omnia.stream(mediaStream, info)` | Send live video or sound to everyone here, including people who arrive later. One at a time, and `null` stops it. |
| `omnia.people` | Everyone on the whole network, in the same shape plus `world` (the id of where they are). |

| `omnia.on(name, fn)` | Gives you |
| --- | --- |
| `'join'`, `'leave'`, `'change'` | the person |
| `'chat'` | `{ id, self, name, color, text }`. Your own lines come back too, with `self: true`. |
| `'message'` | `{ from, data }` |
| `'stream'` | `{ from, stream, info }`. Put `stream` in a video's `srcObject`. |
| `'people'` | nothing. Someone on the network moved worlds, arrived or left. |
| `'me'` | your new name and colour |
| `'status'` | `'online'` or `'offline'` |

`on` returns a function that stops listening.

### A 3D portal

```js
const door = new THREE.Mesh(new THREE.TorusGeometry(2, 0.3, 16, 64), new THREE.MeshBasicMaterial({ color: world.color }));

// in your update loop
if (player.position.distanceTo(door.position) < 1.5) omnia.travel(world);
```

Label it with `world.title`. If `omnia.from` is set, start the visitor a few steps in front of a door back to it, far enough
away that they don't fall straight through.

### Good to know

- **Other people's data is not yours.** `state`, `data` and chat come from someone else's browser. Check that numbers are
  numbers, and write text with `textContent`, never `innerHTML`.
- **Multiplayer is peer to peer.** Browsers connect straight to each other, so people online on Omnia could work out each
  other's IP address, whichever world they are in. Some strict networks block it, so a world must still work alone. Use
  `join({ multiplayer: false })` to leave it out.
- **No server means no referee and no saving.** Nobody stops cheating, and shared state goes when the last person leaves. If you
  need more, use any service you like next to Omnia.
- **Typing in the dock doesn't reach your game.** Its key presses stay inside it.
- **Testing:** open your world in two windows. On localhost you only meet people whose page has the same address and title.

## Without the kit

A portal is just a link, so you can do all of this by hand. It is the same protocol as the Ordinary Game Jam, so jam games can
receive visitors from Omnia and send them back.

| Query | Meaning |
| --- | --- |
| `portal=true` | They came through a portal |
| `username` | Display name |
| `color` | Six hex digits, no `#` |
| `speed` | Optional number |
| `ref` | The address they came from. Link back to it, after checking it starts with `http://` or `https://`. |

To send someone on, go to the next world's address with the same values and your own address as `ref`. The list of worlds is at
<https://callumhyoung.github.io/omnia/worlds.json> and any site may fetch it.

## Getting your door

Use the form at <https://callumhyoung.github.io/omnia/join.html>, or add one file to this repo yourself:

`worlds/my-world.json`

```json
{
  "title": "Night Market",
  "author": "Sam",
  "url": "https://sam.github.io/night-market/",
  "description": "Lanterns, noodles and a stage anyone can play on.",
  "color": "#e4572e",
  "image": "https://sam.github.io/night-market/thumbnail.png",
  "added": "2026-12-31"
}
```

The file name is your world's id. `image` is optional: a picture your own site hosts, shown inside the doorway (about 600 by
800 pixels suits it). `added` keeps doors in order, so yours never moves. Open a pull request and a check tells you if
anything is off. After that, changes to your world need no pull request. Just publish them where it already lives.
