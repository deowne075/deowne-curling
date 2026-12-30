# Cold Draw — best-curling-game-20261228-2125 entry

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) [![rank](https://make.fun/badge/best-curling-game-20261228-2125/deowne075/deowne-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125) [![reward](https://make.fun/badge/best-curling-game-20261228-2125/deowne075/deowne-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entry for the [make.fun bounty](https://make.fun/bounty/best-curling-game-20261228-2125): Make the best curling game.

Cold Draw is a complete top-down curling game in plain canvas JavaScript: drag from
the hack to aim, hold to set speed, release to throw, then sweep (mouse or Space)
to carry your stone into the house. Eight stones a side over 4 ends against a
planning AI (EMBER vs HONEY), with curl physics, takeouts, hammer rules and a
live scoreboard showing end, hammer and score. No build step and no network:
`game/index.html` plays offline in desktop Chrome.

## Layout

```
main.ts        make.fun entrypoint: copies game/ + screenshots/ to /output, writes dossier.json
serve.ts       tiny static server for local play: node serve.ts -> http://localhost:8080
game/          the game (index.html + src/*.js, canvas, WebAudio, no dependencies)
screenshots/   1-start.jpg (cover), 2-play.jpg, 3-end.jpg — real renders via ?shot= scenes
shots.json     screenshot scene list (?shot=start|play|end&seed=1)
vendor/        makefun-game.ts dossier library from the kit, unchanged
```

## Run

```sh
node serve.ts            # play at http://localhost:8080
MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts   # build the dossier locally
```

MIT licensed.
