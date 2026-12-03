# Outdoor — Claude Code Instructions


## Project Brief

@.claude/docs/site-brief.md

> The brief predates everything below. The site is now a build of the founder's
> **Claude Design prototype "Outdoor Website v2"** (project `62e6fc0e-4362-4e77-b666-2bbc08d0c68a`,
> file `Outdoor Website v2.dc.html`; read it with DesignSync after `/design-login`).
> Where the prototype and brand v2.1 disagree, **the prototype wins for the website**
> (founder, 2026-10-11). Brand v2.1 still covers everything the prototype doesn't:
> `C:\Users\Siddhesh\Documents\outdoor-app\docs\Outdoor_Brand_Palette.md`.


## Skills

@.claude/skills/frontend-design/SKILL.md

## Stack

Static HTML, CSS and ES modules, hosted on GitHub Pages (custom domain in `CNAME`).
No build step: what is in the repo is what is served. No third-party requests.

## Project Structure

```
outdoor-waitlist/
├── index.html            ← Home: athlete hero · manifesto · four quarters · squad · Lights out · Pune map · Get the app · next
├── story.html            ← Our story: opener (orbit) · half-time talk · red cards · three phases · Ask the ref (FAQ) · Get the app
├── 404.html              ← VAR "Offside." error page; GitHub Pages serves it at any missing path (root-relative URLs only). Never linked.
├── privacy.html · terms.html · refund.html · pricing.html · contact.html · delete-account.html   ← Legal pages (privacy, terms and delete-account are also the app's links)
├── about.html · waitlist.html · thank-you.html   ← Redirect stubs (→ story.html; the old waitlist pages → Home)
├── favicon.svg · site.webmanifest · robots.txt · sitemap.xml · CNAME
│
├── css/
│   ├── tokens.css        ← Design-system tokens from the prototype; dark on :root, [data-theme="light"] overrides
│   ├── base.css          ← Fonts, reset, glass header, footer, buttons, field, reveals, cursor, page transition
│   ├── home.css · story.css · pages.css (404 · legal)
│
├── js/                   ← ES modules; each page loads one entry module
│   ├── config.js         ← Email and socials (the Play link is written into each page's HTML)
│   ├── site.js           ← Every page: theme, field, header clock + capsule, footer tagline
│   ├── motion.js         ← One scroll frame loop, [data-rv] reveals, count-up, magnetic, tilt, cursor ring
│   ├── transition.js     ← "Lanes" page transition across real pages (sessionStorage flag + <head> class)
│   ├── field.js          ← The app's dot field, fixed to the screen
│   ├── athlete.js        ← The Home hero: one dot-matrix athlete plays five sports on the field's grid
│   ├── fx.js             ← Squad huddles
│   ├── intro.js          ← First-visit "KICK-OFF IN 3·2·1·GO" countdown (Home only)
│   ├── india.js          ← GENERATED: India's official outline + city points for the map
│   └── home.js · story.js · notfound.js · legal.js   ← page entry modules
│
└── assets/
    ├── fonts/            ← WOFF2: DM Sans, Satoshi, Bebas Neue, Space Grotesk, Cormorant Garamond (+ Medium Italic), Dancing Script
    └── images/           ← icons/ (favicon PNGs, touch icon) · og/outdoor-og.png (share card)
```

## Decisions to keep (founder, 2026-10-11)

- **Build the prototype as designed.** Where it bends brand v2.1, it stays bent: the header
  CTA is always orange; the Story headline is Satoshi with "people." in italic Cormorant;
  the Story orbit dot is orange; the footer tagline is Dancing Script; eyebrows are Space
  Grotesk and numbers Bebas Neue alongside the section's other families.
- **No mascot on the site.** The hero is the dot-matrix athlete (2026-12-03), which replaced
  the LED stadium board, which had replaced the mascot hero (superseding the 2026-10-10 "LED
  mascot silhouette" decision).
- **Pune launches first** ("First whistle in Pune"). The map must use India's official outline
  (Natural Earth admin-0, India point of view, in `js/india.js`) — never a world-atlas outline,
  which drops PoK and Aksai Chin.
- **Claims:** free to use, and squad planning + chat. Following *local leagues* is not — don't
  claim it (no Sunday-league examples). Nor is splitting a booking (founder, 2026-12-03).
- **The prototype's review lines are not site copy** (2026-10-12): hints that narrate its own
  interactions ("Hover the board", "Scroll, and watch the city…", "Your waitlist card fills in
  as you type", "Half-time talk below") and the footer's "Lost? Try the 404" link were removed —
  don't bring them back. Real instructions stay ("Tap to start", "Tap to skip").
- **Copy frames Outdoor as an all-sports app**; never "only five sports".
- About is called **Story**. No named team section.
- Dark is the default theme; a visitor's choice is remembered (`localStorage` key `outdoor-theme`).
- Instagram and YouTube stay hidden until they exist (add them to `CONFIG.social`).

## Launch (2026-12-03)

- **The app is out on Google Play.** Every CTA is "Get the app" → the Play listing in a new
  tab, written into the HTML so it works without JS. Android only: no App Store badge.
- **The waitlist is closed.** Its old URLs redirect Home. The privacy policy now promises the
  sign-ups one launch email and then deletion: the Google Sheet goes once that email is sent.
- **The hero is the athlete beside the tagline** (founder, 2026-12-03: the neon banner was "very
  loud", and the quieter scrolling board still repeated the headline and "not looking good at
  all"). The headline is the tagline, "Let's get out humans." Brand v2.1 Part 10.6's silhouette:
  one athlete in Stadium Orange dots on the field's own 16px grid plays a sprint start, a cricket
  drive, a tennis serve, a football strike and a badminton smash. Each strike sends a ripple
  through the field; a tap skips to the next sport; the sport's name sits under the feet. Never
  put words in the hero art.
- **Tennis and badminton never play back to back** (founder, 2026-12-04): their overhead swings
  look alike, so football comes between them.
- **Beside the words on phones too**, as on desktop (founder, same day); the lead and the button
  follow, all on the first screen. The swings reach further than the room beside the words, so
  `athlete.js` fades any dot that swings into the copy (`data-athlete-clear`): the words always
  stay in front. The camera frames each sport's height and centre, and slides with the body if
  it would step off the right edge (football's run-up).
- **No made-up live scores** (founder, 2026-12-03). The illustrative score ticker is gone:
  invented scores marked LIVE can be mistaken for real ones, or passed off as them.
- **Shares carry the tagline** (founder, 2026-12-04): the title, `og:title` and the share card
  read "Let's get out humans."; the card's subline is "One app for every sport. Out now on
  Android." Chat apps cache the card, so its URL carries a version (`outdoor-og.png?v=2`): bump
  it on every page whenever the card changes.

## How the site is built

- **Fonts by role:** DM Sans (body, section heads, wordmark), Satoshi (hero lines), Bebas Neue
  (numbers), Space Grotesk (eyebrows, chips, labels ≤12px), Cormorant Garamond (editorial
  accents), Dancing Script (footer tagline).
- **Dot field:** one canvas fixed to the screen (`field.js`, the app's spec values). Solid
  sections (`background: var(--background)`) cover it; heroes are see-through and carry
  `data-field-zone`, and the blink loop only runs while one is on screen.
- **Motion:** `[data-rv="n"]` reveals (80 ms steps, `data-rvy` rise; judged where the element
  will rest, so a line just above the fold still shows on load), the lanes page transition,
  the first-visit countdown, cursor ring + magnetic buttons + tilt (fine pointers only). All of it
  is off under reduced motion, and content is visible without JS (CSS failsafes).
- **Phones:** one breakpoint at 860px (as in the prototype); the header also tightens below
  380px, the width the full one needs. Check 320, 360, 390, 768 and 1024+, in both themes; no
  sideways scroll.
- **Keep it sparse:** a fact appears once per page; no unverifiable numbers or claims.
- **Class-name traps:** `<html>` carries state classes (`js`, `intro`, `nav-in`, `pt-cover`,
  `pt-out`, `has-cursor`, `rv-ready`) — never give an element one of those names
  (`.intro` once matched `<html>` and blanked the page). Generic modifiers collide too: `.next`
  is the "Next up" card, so the timeline uses `.is-next`.

## Who runs Outdoor (founder, 2026-12-04)

- The legal pages say Outdoor is run **from Amravati, Maharashtra, India, by Siddhesh Haware**,
  who is also the grievance officer. Never the middle name or the street address: both sat on
  four pages from 2026-11-27, for a Razorpay website review that turned out not to be needed.
  Play's listing shows the same name and country.
- On the privacy policy and the terms it comes **last**, never in the opening lines.
- Play and the IT Rules don't need an address: Play wants the developer and a privacy contact,
  the IT Rules a named grievance officer and how to reach them. Paid booking will (the
  E-Commerce Rules want a geographic address): use a business address then, not a home one.

## Still to fill in

- Outdoor isn't registered yet, so the legal pages name no legal entity; add it once it is.
