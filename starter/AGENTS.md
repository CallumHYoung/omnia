# Building an Omnia world

This project is one world on Omnia, a network of web pages friends build and walk between through portals. It can be
anything that runs in a browser. These are social places first: somewhere to turn up, look around and bump into people.

Read the full guide before changing how the world connects to the network:
https://raw.githubusercontent.com/CallumHYoung/omnia/main/BUILD.md

The short version:

- The page must run as static files from one https address, with nothing to install or sign in to.
- Call `join()` from the Omnia kit once at the start. Use `omnia.me.name` and `omnia.me.color` for the visitor.
- If `omnia.arrived` is true, skip title screens and put them straight in the world.
- Give people a way out they can find within a minute. A door that calls `omnia.travel(world)` is best, and
  `mountDock(omnia)` adds a Travel button that covers every world.
- If `omnia.from` is set, put a door back to it near where they start.
- State and messages from other people come from their browsers. Check types and ranges, and write text with
  `textContent`, never `innerHTML`.
- It has to still work when multiplayer can't connect.
