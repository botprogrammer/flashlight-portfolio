# Flashlight portfolio

Pranav Goswami's portfolio is a dark room. Scan the code and your phone becomes the flashlight. Without a phone, the mouse, a finger or the arrow keys hold the light. In a hurry, `/resume` says it all on one plain page.

![The room half explored, with the torch on the monitor](docs/screenshots/laptop-half.jpg)

## Go live from your phone

You need a GitHub, a Vercel and a Render account. All three have free plans. It takes three stops, in this order.

**Before you start:** the hosts build the `main` branch. If this work is still on another branch, open the repository on GitHub, tap **Compare & pull request**, then **Merge**.

**A. Put the website online (Vercel)**

1. Open [vercel.com/new](https://vercel.com/new) and sign in with GitHub.
2. Find `flashlight-portfolio` and tap **Import**.
3. Change nothing. Tap **Deploy**.
4. Copy the address it gives you, for example `https://flashlight-portfolio.vercel.app`. The site already works with the mouse and touch.

**B. Put the relay online (Render)**

5. Open [dashboard.render.com](https://dashboard.render.com) and sign in with GitHub.
6. Tap **New**, then **Blueprint**, and choose `flashlight-portfolio`.
7. It asks for one value. Paste the address from step 4, with no slash at the end:

   | Name | Value | Where |
   | --- | --- | --- |
   | `WEB_ORIGIN` | `https://flashlight-portfolio.vercel.app` (yours) | Render, when creating the Blueprint |

8. Tap **Apply** and wait until it says **Live**. Copy the relay's address, for example `https://flashlight-relay.onrender.com`.

**C. Introduce them to each other (Vercel again)**

9. In Vercel open the project, then **Settings**, then **Environment Variables**. Add this and save:

   | Name | Value | Where |
   | --- | --- | --- |
   | `VITE_RELAY_URL` | `https://flashlight-relay.onrender.com` (yours) | Vercel, Environment Variables |

10. Open **Deployments**, tap the **⋯** beside the newest one, then **Redeploy**.
11. Open the site on a laptop. The code appears when the relay is awake, which takes about a minute after a quiet spell. Scan it.

**If the code never appears:** open `<relay address>/health`. It should say `{"ok":true}`. If it does, `WEB_ORIGIN` does not match the address in the browser bar exactly. For more than one address, separate them with commas. Vercel's preview addresses are not on the list, so pairing works only on the main one.

Phone motion needs `https`, which both hosts provide. `render.yaml` and `vercel.json` hold every other setting. `netlify.toml` is there if you prefer Netlify; the steps are the same.

### Change the words, add the PDF

- Every word and link is in [`apps/web/src/content.ts`](apps/web/src/content.ts). Edit it on GitHub and the site rebuilds.
- To add the resume PDF, open `apps/web/public` on GitHub, tap **Add file**, **Upload files**, and upload it as `resume.pdf`. Its link appears by itself. Check first that it has no phone number.

## Missing content

| What | Where | Until then |
| --- | --- | --- |
| Trade Replay link | `discoveries.monitor.link` in `content.ts` | Its button is hidden |
| Royal Brothers link | `discoveries.poster.link` in `content.ts` | Its button is hidden |
| Resume PDF | `apps/web/public/resume.pdf` | Its link is hidden |

## How it works

```
 phone                          relay (Render)                laptop (Vercel page)
 ───────────────────            ──────────────────            ─────────────────────────
 sensor angles                  checks who, what,             One Euro filter
 → quaternion                   how much and how often        → ease on every frame
 → direction of the back   ──►  and passes it on         ──►  → torch, shadows, objects
 → yaw, pitch from centre       (stores nothing)
 at most 30 a second       ◄──  "found one"              ◄──  buzz on discovery
```

| Folder | What is in it |
| --- | --- |
| `packages/shared` | Message types and checks, the motion maths, the smoothing filter |
| `apps/relay` | `relay.ts` is the whole server, `limits.ts` the rate limits |
| `apps/web/src/room` | The Three.js room: surfaces, shapes, objects, effects, quality |
| `apps/web/src/experience.ts` | The frame loop: holding the light, hints, the ending |
| `apps/web/src/aim.ts` | Decides who holds the light: mouse, keys, touch or phone |
| `apps/web/src/link` | Pairing, from the laptop's side and the phone's |
| `apps/web/src/torch` | The phone page |
| `apps/web/src/ui` | React: captions, code, credits. Never touched per frame |
| `e2e` | Browser tests |

`/beam-test` is a hidden page with a black screen, a white circle and live numbers. Use it to judge the feel of the phone on its own.

The reasons behind the choices are in [`docs/decisions.md`](docs/decisions.md). The original brief is [`PRD.md`](PRD.md).

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run dev:relay                                      # http://localhost:8787
VITE_RELAY_URL=http://localhost:8787 npm run dev       # http://localhost:5173
npm run check                                          # types, lint, unit tests, builds
npm run e2e                                            # browser tests (npx playwright install chromium first)
```

## Measured results

Measured on 23 December 2026 with `node tools/measure.mjs`.

**Machine:** a cloud container with 4 cores of an Intel Xeon at 2.30 GHz and **no graphics card**, Linux 6.18, Chromium 159. Chromium drew every pixel in software (SwiftShader).

| What | Result |
| --- | --- |
| Time between frames, full quality, 1440 × 900 | median 333 ms, p95 483 ms (software drawing) |
| Time between frames, lowest quality, 1152 × 720 | median 233 ms, p95 283 ms (software drawing) |
| Our own code per frame, full quality | median 1.8 ms, p95 3.4 ms, of the 16.7 ms a 60 fps frame allows |
| Phone → relay → laptop, all on this machine | median 1.05 ms, p95 1.56 ms |
| Laptop → phone → laptop, all on this machine | median 0.71 ms, p95 1.71 ms |
| `/beam-test` with a simulated phone | 30 updates a second, 60 fps, round trip about 2 ms |
| First-load JavaScript | 82 KB gzipped (limit 250) |
| Loaded after | 159 KB for the room, 13 KB for the relay client |

These frame times say nothing about a real laptop: the slow part here is drawing without a graphics card. **60 fps on an ordinary laptop is the target but has not been measured.** Relay delay over the internet will be the network's, not these numbers.

## Known problems

- **Phone motion has never been tried on a real phone.** It was tested with simulated sensor events in Chromium. Try it on an iPhone and an Android: the permission question, the feel, re-centring, reconnecting after locking the screen, and buzzing (iPhones do not support it in the browser).
- **60 fps is unproven,** as above.
- **The room was only seen through a software renderer.** Real graphics cards may differ slightly in shadow softness.
- **The first visitor after a quiet spell waits about a minute for the code,** because the free Render plan sleeps. The mouse works meanwhile.
- **Reloading the laptop page ends the pairing.** The phone must scan the new code.
- **The per-address limits can be dodged** by forging a header. See decision 6.

## Assets

None from outside. Every object, texture, picture and sound is made in code in this repository. The sharing image is a picture of the room itself, made by `tools/screens.mjs`. Fonts are the visitor's own system fonts.

![The room fully lit](docs/screenshots/laptop-lit.jpg)
