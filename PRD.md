# Flashlight portfolio build brief

This is the complete brief for Claude Code. Build it in one run without asking the owner anything. The owner is Pranav Goswami, a frontend-focused software engineer.

## 1. What we are building

A portfolio website that opens in total darkness. The visitor scans a QR code and their phone becomes a flashlight. They move their real hand, the beam moves on the laptop, and they discover Pranav’s work inside a dark 3D room.

**Audience:** recruiters and engineers with very little time. Most will be on a laptop. Some will open it on a phone.

**The feeling:** quiet, a little mysterious, then delightful. A short film set, not a game level.

### The moments that matter

1. **Darkness.** The page opens almost black, with a QR code and one line: “Point your phone here.”
2. **The click.** They tap “Turn on flashlight”. The phone screen lights up and, at the same instant, a beam hits the wall on the laptop.
3. **The shadows.** Real shadows slide behind objects as the light moves. This is where the wow comes from.
4. **Discovery.** Holding the light on an object for about a second brings it to life.
5. **Lights on.** When all four are found, the room lights flicker on and the whole space is revealed.

## 2. How to work

1. Read this whole brief and save it in the repo as `PRD.md`.
2. Post a short plan and copy the checklist from section 11 into the chat.
3. Build in the order in section 10. Commit after each step that works, and push if a GitHub repo is connected.
4. Never ask a question. Make a sensible choice and record it in `docs/decisions.md` with the alternatives and the reason.
5. After steps 4 and 7, publish a private artifact preview in mouse and touch mode, always to the same link. The phone link can’t work inside an artifact, so say so on the preview.
6. If something is blocked after three serious attempts, record it under Known problems in the README and move on.

**Never** fake a result, weaken a test to make it pass, invent facts about Pranav, or claim that the phone motion was tested on a real phone. Only the owner can do that.

## 3. Three ways to hold the light

| Visitor | How the light moves |
| --- | --- |
| Laptop with phone | Phone motion |
| Laptop without phone | Mouse, from the first second |
| On a phone | Drag a finger across the room. No QR code |

The mouse must work before, during and after pairing. If the phone disconnects, control returns to the mouse smoothly with a small message.

**In a hurry:** a “Just show me the resume” link is always visible and readable. It opens a fast, plain page at `/resume` with all the same content, which works without 3D and without JavaScript.

## 4. Connecting the phone

### Two parts

- **Website:** static files, for Vercel or Netlify. It must open instantly.
- **Relay:** a small Node and Socket.IO server that only passes messages between two devices. It can run on Render.

Keep them separate. A free Render server sleeps when idle and takes about a minute to wake. If the website lived there, a recruiter would see a loading page. Instead, the site opens at once and wakes the relay in the background. Show the QR code only when the relay is ready. Until then, show “Move your mouse to look around”.

### Pairing

1. The laptop asks the relay for a room and gets a long random token.
2. The QR code holds a link to `/torch#<token>`. Putting it after the `#` keeps it out of server logs.
3. The phone opens the link and joins.
4. The visitor taps “Turn on flashlight”. Motion permission is requested inside that tap, because iPhones require it.
5. The laptop shows “Phone connected” and the beam appears.

### Relay rules

- One laptop and one phone per room. A second phone gets a clear message.
- Unused rooms expire after 10 minutes. Paired rooms expire 2 minutes after both sides leave.
- Accept only known message types, check every number is finite and in range, cap message size, and limit messages per second and rooms per IP address.
- Allow connections only from the website’s address, set by an environment variable.
- Store nothing and log no personal data.
- Provide a `/health` route.
- If the phone drops for a few seconds, it reconnects to the same room by itself.

## 5. Making it feel like a real flashlight

This is the most important engineering in the project.

**Which way it points.** Use the direction the **back of the phone** faces, because that’s where a real phone torch is, and it’s how people hold the phone after scanning.

**The maths**

- Turn the browser’s alpha, beta and gamma angles into a quaternion. Don’t use the raw angles for left and right, because they jump when the phone is upright.
- Work out the back-facing direction in world space, then its yaw and pitch.
- When the button is tapped, save that yaw and pitch as the centre. Everything after is measured from there.
- Wrap yaw differences to between -180 and 180 degrees.
- Rolling the phone must not move the beam.

**Smoothness**

- Send about 30 updates a second, and only the latest value. Never queue old ones.
- Smooth on the laptop with a One Euro filter: steady when the hand is still, quick when it moves.
- Draw every frame, moving towards the latest target.
- Clamp the beam to the room, with a soft edge instead of a hard stop.

**On the phone screen**

- A big glowing torch, connection status and a “Re-centre” button. Double-tapping anywhere also re-centres.
- Keep the screen awake where the browser allows it.
- Buzz on each discovery where supported. Never depend on it.
- If motion is refused or missing, turn the screen into a touchpad that moves the beam, and explain it in one friendly line.

**Hidden test page:** `/beam-test` shows only a black screen and a white circle that follows the phone, plus live numbers for updates per second and round-trip delay. The owner will use it to judge the feel.

## 6. The room

A designer’s studio at night, seen from one fixed spot. It should look like someone with real taste lives there.

| Object | When you hold the light on it | Content |
| --- | --- | --- |
| Monitor on the desk | The screen wakes and a small trade replay plays | Trade Replay |
| Chess piece on a shelf | The piece turns and a few others rise beside it | Checkmate 3D |
| Framed travel poster on the wall | The road in the poster starts moving | Royal Brothers |
| Half-open drawer | It slides open and a page lifts out | Resume, including Tekion |

**Discovery**

- Holding the light on an object for about 0.8 seconds triggers it. A faint ring fills so people understand what’s happening.
- A short caption appears beside it: a title, one sentence and one link. No big popup.
- Show progress quietly, such as four small dots.
- Give a gentle hint after 12 seconds without a discovery, such as dust drifting towards the nearest hidden object.
- Finding all four should take under 30 seconds.

**One secret:** a small note behind something, not counted in the four: “You’re curious. We’d get along.”

**The ending:** the ceiling light flickers twice and warms up. The room is beautiful fully lit too. Show his name, “Software engineer”, and links to Email, GitHub, LinkedIn and Resume. The visitor can switch the lights off and explore again.

### Look

- A warm torch in a cool dark room. The beam has a bright centre, a soft edge and a little visible dust.
- Real shadows from the torch. This is not optional.
- Darkness is not pure black: the largest shapes are barely visible, so people sense a room.
- Build the objects in code from simple, well-proportioned shapes. Any outside asset must be CC0 and listed in the README.
- No neon, purple gradients, glass panels, emoji or game-style interface.
- Don’t use company logos or copy their branding. Make original artwork.

### Sound

Off by default, with a clear switch: a torch click, a soft room tone and a small sound per discovery. Make them in code.

## 7. Content

Keep all of it in one file, `src/content.ts`, so the owner can edit it easily. Use only the facts below. If a link is empty, hide its button and list it in the README as missing.

- **Trade Replay:** “Replay your trades like a film and see what your bad habits cost you.” Link: empty, the owner will add it.
- **Checkmate 3D:** “Real-time multiplayer 3D chess in the browser.” Link: https://checkmate3d.onrender.com/
- **Royal Brothers:** “Cut page load time by about half on a booking platform with 1M+ monthly users.”
- **Tekion:** “Led 4 engineers building the frontend of an integrations platform for dealers and carmakers.”
- **GitHub:** https://github.com/botprogrammer
- **LinkedIn:** https://linkedin.com/in/p03goswami
- **Email:** p03goswami@gmail.com
- **Resume PDF:** `public/resume.pdf`, the owner will add it. Never publish a phone number.

## 8. Technical requirements

- TypeScript (strict), Vite and Three.js. Use React only for the plain interface around the scene, not for per-frame updates.
- One repo: `apps/web`, `apps/relay` and `packages/shared` for message types and the motion maths.
- One shadow-casting light while exploring. Lower quality automatically on slow devices, in this order: resolution, dust, shadow size. Keep shadows on.
- The dark screen, message and resume link appear before the 3D code finishes loading.
- First-load JavaScript under 250 KB gzipped, with the rest loaded after.
- Target 60 fps on an ordinary laptop. The cloud machine may have no graphics card, so record the machine beside every number.
- If 3D isn’t available, go to the plain resume page with a friendly line.
- Pause drawing when the tab is hidden.

**Accessibility**

- Arrow keys move the light, Tab jumps between the four objects, Enter opens the link.
- Announce discoveries to screen readers.
- Respect reduced motion: no flicker, no drifting dust, simple fades.
- The flicker must never flash more than three times in a second.
- Captions have strong contrast at any beam position.

**Search and sharing:** page title, description and a preview image that shows a torch beam on a dark wall.

## 9. Going live

The owner has only a phone right now, so make this simple.

- Include `render.yaml` for the relay and the settings file for Vercel.
- The README has a “Go live from your phone” section with numbered steps, the exact environment variables and where to paste each one.
- The site must still work fully with the mouse if the relay address is missing.
- Phone motion needs a secure `https` address, which both hosts provide.

## 10. Build order

1. Project setup, shared message types and the relay with tests.
2. The motion maths with tests, then the phone page.
3. `/beam-test`, working from a simulated phone to a laptop browser. **Get this smooth before building the room.**
4. The room, torch and shadows with mouse control. Publish a preview.
5. The four discoveries, captions, secret and ending.
6. Pairing flow, reconnecting, touch mode and every fallback.
7. Visual polish. Take screenshots dark, half explored and fully lit, on laptop and phone. Criticise them honestly and improve them at least twice. Publish a preview.
8. Resume page, accessibility, performance, README and final checks.

If time or usage is running out, finish the current step properly rather than starting the next one.

## 11. Definition of done

Show evidence in the chat for every item.

- [ ] Type check, lint, unit tests and production build all pass, with their output shown
- [ ] Motion tests cover centring, yaw wrap-around, an upright phone, rolling without beam movement, and clamping
- [ ] Relay tests cover a second phone, expired rooms, bad messages, rate limits and reconnecting
- [ ] A Playwright test with two browser windows pairs a simulated phone and moves the beam on the laptop
- [ ] Playwright passes for mouse mode, touch mode, keyboard mode, all four discoveries, the ending and phone disconnect
- [ ] The site works with the relay switched off
- [ ] `/resume` works with JavaScript disabled
- [ ] Screenshots on laptop (1440 × 900) and phone (390 × 844) were taken, looked at and improved twice
- [ ] Measured frame times and local relay delay are reported with the machine noted
- [ ] No console errors in a full run through
- [ ] The README has go-live steps, architecture, measured results, missing content and known problems
- [ ] `docs/decisions.md` explains the split hosting, back-of-phone direction, quaternions, smoothing and security choices
- [ ] The final preview link is posted, and everything is committed

## 12. Final message to the owner

Keep it short: the preview link, how to go live from a phone, what must be tested by hand on a real iPhone and Android, what’s missing, and the three things most worth improving.
