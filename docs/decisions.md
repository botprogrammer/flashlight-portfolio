# Decisions

Each entry says what was chosen, what else was possible, and why.

## 1. The website and the relay are hosted apart

**Chosen:** static files on Vercel, a small Socket.IO server on Render.
**Instead of:** one Node server for both; a serverless function; peer-to-peer WebRTC; a hosted service such as Pusher.
**Why:** a free Render server sleeps and takes about a minute to wake. If it served the page, a recruiter would meet a loading screen. Apart, the page opens at once, and the relay wakes in the background while the mouse already works. Serverless functions do not hold WebSockets open well. WebRTC still needs a server to introduce the two devices, and fails on some office networks. A hosted service adds an account and a key.

The browser asks `/health` until the relay answers, and only then downloads Socket.IO and asks for a room. No QR code is shown before it can work.

## 2. The beam leaves the back of the phone

**Chosen:** the direction the back of the phone faces.
**Instead of:** the top edge, like a TV remote.
**Why:** a real phone torch is on the back, and after scanning a code people are already holding the phone upright with its back to the laptop. Pointing the top edge would mean changing grip first.

## 3. Quaternions, not raw angles

**Chosen:** alpha, beta and gamma become a quaternion; the vector (0, 0, −1) is turned by it; yaw and pitch are read from that vector.
**Instead of:** using alpha for left and right and beta for up and down.
**Why:** an upright phone sits exactly where the browser's angles are degenerate. Alpha and gamma can swing by 180° while the hand barely moves. The direction vector has no such jump. Two things follow for free: rolling the phone turns the vector about itself, so the beam stays still, and a test proves the path crosses a raw jump of more than 90° while the result moves by less than half a degree.

Yaw differences are wrapped to −180…180. When the phone points straight up or down there is no heading, so the last one is kept.

The phone does this maths and sends two numbers relative to its own saved centre. The laptop never needs to know how the phone is held.

## 4. Smoothing

**Chosen:** the phone sends at most 30 values a second, always the latest. The laptop runs a One Euro filter on each axis, then eases towards the result on every drawn frame.
**Instead of:** a plain moving average; a Kalman filter; sending every sensor event.
**Why:** an average is either shaky or late. One Euro is heavy when the hand is still and light when it moves, with two understandable settings. A Kalman filter needs a model of the hand and more tuning for little gain. Sending everything (60 or more a second) fills a slow connection with old positions.

"Volatile" messages are dropped, not queued, when the connection is busy. The filter uses the phone's own clock, so uneven network timing does not look like uneven movement.

26° of yaw or 17° of pitch reaches the edge of the view. Past 80% of the way, the beam slows smoothly and never leaves the room.

## 5. Who holds the light

The last deliberate movement wins. Moving the mouse takes the beam at once, even while a phone is connected; 1.2 seconds after it stops, the phone leads again. Every change of hands is eased over 0.7 seconds. Browsers send mouse moves on page load that nobody made, so the first position is only remembered, not acted on.

## 6. Relay security

- **The token** is 24 random bytes. It sits after the `#`, so it never reaches the web host's logs.
- **Each side also gets a private key** when it joins. The code on the screen can be seen by anyone in the room, so a phone that drops has its place held for 15 seconds for its own key. After that a new phone may use the code, so nobody is locked out by closing a tab.
- **Origin is checked on every transport.** CORS does not cover WebSockets.
- **Messages** are rebuilt from known fields only, by role. Numbers must be finite and in range. The size cap is 2 KB, the rate 60 a second. Repeated junk ends the connection.
- **Rooms and joins** are counted per address in memory for ten minutes, then forgotten. Nothing is stored or logged. There is a ceiling of 2,000 rooms.
- **The visitor's address** comes from the first `X-Forwarded-For` entry when `TRUST_PROXY=1`. That entry can be forged. The alternative, the last entry, is the host's own proxy on Render and would put every visitor in one bucket. The global ceiling covers the gap.

## 7. The room

- **One shadow-casting light at a time.** The torch casts shadows while exploring. At the ending the ceiling light takes over in the dark moment between them. Both shader sets are compiled up front so nothing stutters.
- **The torch is held low and to the side of the eye,** and moves the opposite way as it turns. From the eye's own position every shadow would hide behind its object.
- **Two arrangements of the same furniture,** one for wide screens and one for phones held upright, instead of a cropped view or a turning camera.
- **Beam depth** follows what it lands on, eased, so the light does not hop at edges.
- **Quality** drops in the brief's order: resolution, dust, shadow size. If three drops in a row do not help, the frame rate is being capped by the device, and the quality is given back.
- **At the moment of pairing the beam lands on the monitor,** the middle of the room, so the first discovery comes quickly.

## 8. Interface

- **System fonts.** The brief allows only CC0 assets, and good web fonts are under the Open Font License. System serif and sans faces cost no download.
- **Solid dark plates behind words** instead of text over the scene or blurred glass, so contrast holds wherever the beam is.
- **The QR code starts large in the middle** and steps into the corner once someone uses the mouse. It is dark on light because some scanners cannot read the reverse.
- **The resume page is filled in at build time** from `content.ts`. It ships no JavaScript.
- **The PDF link appears by itself** once `apps/web/public/resume.pdf` exists.
- **Chrome now also asks before sharing motion,** not just iPhones, so the request is made inside the tap everywhere.
- **TypeScript 6, not 7.** The lint tools do not support 7 yet.
