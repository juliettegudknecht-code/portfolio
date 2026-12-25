# juliettegud.com

Portfolio of Juliette Gudknecht, federal data scientist. Live at [juliettegud.com](https://juliettegud.com/).

- Part of the HUD team that calculates about $5 billion a year in grants using formulas set by Congress.
- Co-managed 12 national data collections and oversaw more than $20 million a year in grants at the U.S. Department of Education.
- Automated the Excel output and data checks for 77 national data products.

Hand-built with plain HTML, CSS, and JavaScript. No frameworks, no build step, no trackers. Everything the site needs is in this repository.

## Structure

```
index.html                          page content and a small inline intro gate
og.jpg                              social share card
assets/
  css/
    base.css                        fonts, color variables, resets, typography
    components.css                  hero, case studies, sections, folders, timeline, dark starfield theme
    metro.css                       station vault, system map, arrival board, station pop-ups
    responsive.css                  tablet and mobile adjustments (loads last)
  js/
    main.js                         dialogs, scrollspy, and music
    accessibility.js                accessibility panel, settings persisted to localStorage
    metro.js                        train, map zoom, console, station pop-ups and links
    animations.js                   scroll reveal and starfield
  images/                           photos and the nebula background
  fonts/                            Atkinson Hyperlegible and Bricolage Grotesque (woff2)
  Juliette-Gudknecht-Resume.pdf     earlier one-page resume (the site links the copy in the repository root)
```

## Running locally

Any static server works:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Opening `index.html` directly from disk also works for most of the site.

## Downloadable map

The PDF and PNG behind the "Export" buttons are drawn from the page. After changing a stop, run `node tools/export-map.js http://localhost:8000/` (needs Playwright) to redraw them.

## Accessibility

The panel in the corner offers reduced motion, plain language, larger text, high contrast, a readable font, underlined links, and image captions. Settings persist between visits. All animations also respect the `prefers-reduced-motion` system setting, and the site is keyboard navigable.

## Credits

- [Atkinson Hyperlegible](https://brailleinstitute.org/freefont) by the Braille Institute
- [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) by Mathieu Triay
- [Special Gothic](https://github.com/alistairmccready/Special-Gothic), [Martian Mono](https://github.com/evilmartians/mono), Doto, Londrina Solid and Gaegu, all under the SIL Open Font License
- Photos are my own. The nebula background texture was generated with an AI image tool and sits behind a hand-drawn star field.

(c) 2026 Juliette Gudknecht. Views my own.
