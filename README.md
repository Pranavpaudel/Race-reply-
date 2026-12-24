# Race Replay

Pick a Formula 1 race and watch it again in the browser. All the cars move around the track, with a live leaderboard, tyre strategy, a gap chart for any two drivers, and a timeline you can drag to any moment.

![The replay partway through the race, with cars on track, leaderboard, tyre strategy and gap chart](docs/screenshot.png)

The first race here is Montreal 2024, which was wet, then dry. It had four lead changes, two safety cars and five retirements, and OpenF1 has complete data for it.

Built with React, TypeScript, Vite, CSS Modules and Canvas 2D. There are no chart, state or UI libraries, and no backend.

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run dev
```

`npm test`, `npm run lint` and `npm run build` do what they say. The race data is already in `public/races`, so none of this calls the API.

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left, Right | Jump 10 seconds |
| Up, Down | Select the driver ahead or behind |

The address bar keeps the race, time, speed and drivers, so copying it shares the moment.

## The data pipeline

```
npm run build-race -- "2024 Silverstone" "2023 Las Vegas"
```

Name a race by its year and circuit, city or country. An OpenF1 session key works too, and Canada 2024 is `9531`. Each race gets a folder in `public/races` and a line in `index.json`, which fills the race menu. A race the script can't build is skipped with the reason. A year on its own, like `2024`, builds every race of that season that isn't here yet.

The same script runs on GitHub (`.github/workflows/races.yml`). Start it from the Actions tab to add a season. Every Tuesday it also looks for new races and commits what it finds.

The browser fetches a race when you pick it, so adding more doesn't slow the site down. It fetches the packed files, not OpenF1 itself: one race takes about 170 requests, and at 30 a minute each visitor would wait about six minutes. Data from 2023 on is free. Live races would need OpenF1's paid plan and a server.

1. **Fetch** (`scripts/openf1.ts`, `scripts/fetch-race.ts`). Requests go out one at a time, at least 2.1 seconds apart to respect the free limit, and retry with backoff on 429 and 5xx. Location comes in 15-minute windows per driver. Every response is cached in `.cache`, so only the first run is slow (about six minutes).
2. **Shape** (`scripts/shape-race.ts`). Each car reports its position at its own irregular moments, about 3.7 times a second. The script resamples all of them onto one clock, a sample every 250 ms. Holes longer than 2.5 seconds stay marked as missing. The track outline is the fastest lap that didn't touch the pit lane.
3. **Encode** (`src/data/binary.ts`). Positions become Int16 values, stored as the change from the previous sample and then gzipped.

| File | Raw | Compressed |
| --- | --- | --- |
| `positions.bin`, 514,580 positions | 2,010 KB | 1,071 KB |
| `race.json`, everything else | 345 KB | 145 KB |
| Total | 2,355 KB | 1,216 KB |

## The render loop

`RaceClock` (`src/engine/clock.ts`) holds the race time, outside React. Each animation frame moves the clock forward and then draws the canvas from it.

React panels can't re-render 60 times a second without stuttering, and nobody can read numbers that fast. The clock tells them about changes four times a second instead, through `useSyncExternalStore`.

Finding a moment is never a scan. Position samples are evenly spaced, so the time gives the array index directly. Running order, laps and gaps use a binary search. A Web Worker decodes the binary and hands over its memory without copying it. The loop stops while the tab is hidden and skips drawing when nothing has changed.

### Measured frame rate

Production build at 60x with every car on track, 1440 × 900 at 1.5x pixel density, in headless Chrome over 8 seconds. The machine has an Intel Core i7-13650HX with integrated UHD graphics. It is faster than a mid-range laptop, so the CPU was also slowed down with Chrome's throttling.

| CPU | Average | Slowest 1% of frames |
| --- | --- | --- |
| Full speed | 60.0 fps | 17 ms |
| 2x slower | 59.8 fps | 18 ms |
| 4x slower | 57 fps | 34 to 50 ms |

1x, 5x and 20x also hold 60 fps at full speed.

## The hardest problem

The first version ran at 60 fps on my machine, but dropped to about 54 with the CPU slowed down 4x. The average hid the real issue: about three slow frames a second, the worst taking 100 ms.

They lined up with the React updates, so I memoised the panels. That barely helped. A performance trace showed that most of the time went on style and layout, not JavaScript:

- The code that slides leaderboard rows read a row's height between starting animations. Each read made the browser redo the layout, up to 20 times per update. Now it reads the height once.
- The timeline set a CSS variable on its container. Every mark inside inherited it, so all of them were restyled whenever the playhead moved. Now the variable sits on the playhead alone.
- New text in the leaderboard could resize its columns and disturb the whole page. Fixed column widths and `contain` keep each change inside its panel.

The last step alone cut main-thread work by about 40%.

## What the data can and can't say

- OpenF1 sends a leader's gap, or "+1 lap", only when it changes, while gaps in seconds refresh every few seconds. The first kind is held until the next reading. The second disappears after 30 seconds without one.
- A lapped car has no gap in seconds, so the comparison line breaks there.
- Every gap is measured to the leader. When the lead changes, one driver's last reading can still belong to the old leader. The comparison leaves those few seconds out, because mixing two leaders gave jumps of 20 seconds.
- After a red flag on lap 1, OpenF1 gives the restart as the start of lap 1. The build takes the first start from race control, so Monaco and Japan 2024 begin where they really began.
- OpenF1 doesn't mark retirements directly. A driver counts as retired when their last lap has no lap time, from the moment the car stops for good.

Unofficial fan project, not associated with Formula 1. Data from [OpenF1](https://openf1.org).
