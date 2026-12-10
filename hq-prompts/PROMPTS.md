# EVOBRAND HQ home hero: what to generate

The tour has four stops. Scrolling flies you from one to the next:

1. **Campus**: lake, mountains and the floating sphere (ref-1-campus.webp)
2. **Lobby**: the sphere atrium (ref-2-lobby.webp)
3. **Operations floor**: the desks with the screens (ref-3-floor.webp)
4. **Meeting room**: the current home page's room, kept as it is (ref-4-meeting.webp)

**Your icon replaces the generic sphere.** Every still and film uses `evobrand-icon.png` as a second input image (a reference image), and each prompt says to reproduce it exactly.

The site builds the headline and the glass card in code, so the images must have **no text, no card and no UI**. Your three references have the card burned in. Make clean copies first, then the films.

Use 16:9 throughout, 1080p if your free tier allows it (720p works too). Turn audio off.

---

## Step 1: clean stills (3 images)

Give each prompt two input images: the reference picture, and `evobrand-icon.png`. Ask for the same picture with no overlay and your icon in place of the generic sphere.

**1-campus.png** (inputs: ref-1-campus.webp + evobrand-icon.png)
```
Recreate this exact scene with no text, no headline, no card and no interface of any kind: the same lakeside glass headquarters campus at blue hour, the same circular glass rotunda with cyan-lit workstations inside, the EVOBRAND icon floating above the rotunda in place of the old sphere, large and softly glowing, the same snow-capped mountain behind it and the same mirror-still lake and reflections. Where the card was, continue the lake, shoreline and trees naturally. Same camera, framing, colors and lighting. Photorealistic.

THE LOGO: replace the generic glowing sphere with the second input image, the EVOBRAND icon, reproduced exactly: a glossy silver-white sphere wrapped by three bright cyan-blue ribbons, each ending in a round dark-blue node with a white center, the ribbons sweeping around the left side and ending on the right. Keep its shape, colors and ribbon layout identical; no extra rings, no network lines, no hat. It may glow softly cyan.
```

**2-lobby.png** (inputs: ref-2-lobby.webp + evobrand-icon.png)
```
Recreate this exact scene with no text, no headline, no card and no interface of any kind: the same tall steel-and-glass atrium lobby at night, the EVOBRAND icon hanging large in the center in place of the old sphere, its reflection on the polished dark floor, the cyan light lines on the ceiling and floor, the steel columns, the lounge seating, and the glass wall onto mountains at dusk. Where the card was, continue the columns, glass wall and floor naturally. Same camera, framing, colors and lighting. Photorealistic.

THE LOGO: replace the generic glowing sphere with the second input image, the EVOBRAND icon, reproduced exactly: a glossy silver-white sphere wrapped by three bright cyan-blue ribbons, each ending in a round dark-blue node with a white center, the ribbons sweeping around the left side and ending on the right. Keep its shape, colors and ribbon layout identical; no extra rings, no network lines, no hat. It may glow softly cyan.
```

**3-floor.png** (inputs: ref-3-floor.webp + evobrand-icon.png)
```
Recreate this exact scene with no text, no headline, no card and no interface of any kind: the same night operations floor inside a glass atrium, curved desks with rows of glowing cyan monitors, the EVOBRAND icon hanging above in place of the old glass sphere, gold light rings on the balconies, polished reflective floor, city lights through the glass wall. Change the warm gold balcony lighting to cool white and cyan so it matches the rest of the building. Where the card was, continue the desks, balconies and floor naturally. Same camera and framing. Photorealistic.

THE LOGO: replace the generic glowing sphere with the second input image, the EVOBRAND icon, reproduced exactly: a glossy silver-white sphere wrapped by three bright cyan-blue ribbons, each ending in a round dark-blue node with a white center, the ribbons sweeping around the left side and ending on the right. Keep its shape, colors and ribbon layout identical; no extra rings, no network lines, no hat. It may glow softly cyan.
```

---

## Step 2: films (3 clips, each about 8 to 10 seconds)

Give each film a **start frame and an end frame**, plus `evobrand-icon.png` as a reference image if your tool allows one, so the icon stays the same while the camera moves. That way each film ends on exactly the picture the next one starts on, and the tour plays as one continuous move.

**film-1-campus-to-lobby.mp4** (start frame: 1-campus.png, end frame: 2-lobby.png)
```
One continuous, smooth, slow drone shot with no cuts. The camera glides forward low over the still lake toward the glass rotunda, rises gently past the floating EVOBRAND icon (silver sphere with three cyan ribbons ending in round nodes, exactly as in the reference image), then descends and passes straight through the glass wall into the tall atrium lobby, settling on the view down the center of the lobby with the large EVOBRAND icon hanging ahead. Steady speed, stable horizon, no people, no text. Photorealistic, cinematic.
```

**film-2-lobby-to-floor.mp4** (start frame: 2-lobby.png, end frame: 3-floor.png)
```
One continuous, smooth walking camera move with no cuts. The camera moves forward under the hanging EVOBRAND icon, across the polished floor, through the atrium and out onto the operations floor, settling on the curved rows of desks with glowing cyan monitors and the EVOBRAND icon above. Steady eye-level glide, no people, no text. Photorealistic, cinematic.
```

**film-3-floor-to-meeting.mp4** (start frame: 3-floor.png, end frame: ref-4-meeting.webp)
```
One continuous, smooth walking camera move with no cuts. The camera glides past the rows of desks, turns gently right and passes under a curved brushed-steel arch into the round meeting room: a long walnut table with cream leather chairs on a round rug ringed with cyan light, a glass wall onto the night city skyline. It settles on the room as framed in the end frame. Steady eye-level glide, no people, no text. Photorealistic, cinematic.
```

Note: the meeting-room picture has a dark navy fade on its left third, where the headline sits. If your tool carries that fade into the film's last frames, that's fine: the site uses the same fade.

---

## Step 3: send them over

Put the files in this folder (`hq-prompts/`) or attach them in the chat:

- 1-campus.png, 2-lobby.png, 3-floor.png
- film-1-campus-to-lobby.mp4, film-2-lobby-to-floor.mp4, film-3-floor-to-meeting.mp4

I'll convert them for the web, trace the scrubbing, and wire up the four stops.

---

## Redo: meeting room without the navy fade (December 2026)

The old meeting-room picture (clean/4-meeting.jpg) has a flat dark navy fade over its left third, left over from the old home page. The site draws its own shade now, so the room should run edge to edge.

**4-meeting.png** (attach clean/4-meeting.jpg as the reference; 16:9, 2K or larger)

Recreate this exact meeting room at night with the dark navy fade on the left third removed: the room continues all the way to the left edge. Keep the long walnut table on its steel pedestal, the cream leather chairs, the round grey rug ringed with a cyan light line, the curved brushed-steel arch with the glowing cyan ring in the ceiling, the potted plants, the lounge sofas and the floor-to-ceiling glass wall onto the night city skyline, all in the same places. On the left, where the fade was, continue the room naturally: the curved glass wall and its steel mullions with more of the city skyline and dusk sky behind, the left leg of the steel arch, a second small lounge area with a low sofa, a floor lamp and a potted tree, warm cove lighting along the upper balcony, and the polished dark floor with its reflections. No people, no text, no logos, no interface, no dark gradient or vignette on any side. Same camera height, lens, colors and lighting as the reference. Photorealistic.

**film-3-floor-to-meeting.mp4** (start frame: clean/3-floor.jpg, end frame: the new 4-meeting.png)

The film must be made again so it ends on the new picture. Use the same prompt as before (Step 2 above), without the note about the navy fade.
