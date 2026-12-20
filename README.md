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
| `starter/` | A small world to copy. Live as Starter Meadow, and published as the template repo. |
| `tools/` | Checks and builds `worlds.json`, and the local server |
| `omnia.config.json` | Name, public address and repos |

Worlds load the kit from this site, so a push to `kit/` changes every world at once. Keep its functions backwards compatible.

## Looking after it

**Adding a friend:** they open a pull request from the join page. The check confirms the file is valid and the site answers.
Open the link yourself, then merge. Their door appears about a minute later. GitHub asks you to approve the check the first
time someone new opens one.

**Removing a world:** delete its file in `worlds/`.

**First setup**

1. Push this repo to `CallumHYoung/omnia`. In Settings, Pages, set the source to **GitHub Actions**.
2. Make an empty public repo `CallumHYoung/omnia-starter`, then publish the starter to it with the command below. In its
   Settings, tick **Template repository**.

**After changing `starter/`:**

```bash
git subtree push --prefix starter https://github.com/CallumHYoung/omnia-starter.git main
```

Uses [three.js](https://threejs.org) and [Trystero](https://github.com/dmotz/trystero), both MIT, bundled in `vendor/` folders.
