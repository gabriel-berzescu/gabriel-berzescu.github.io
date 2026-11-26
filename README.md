# gabriel-berzescu.github.io

The index page for everything of mine that is served by GitHub Pages.

For this to be served at `https://gabriel-berzescu.github.io/`, the repository must be named exactly
`gabriel-berzescu.github.io`.

## How the list is built

The page merges two sources when it loads:

1. **`projects.json`**, written by hand. Entries are grouped by `category` (sections follow the order of `"categories"`), in file order within each, with their own title, blurb,
   tag and image.
2. **The GitHub API.** Every public repository with Pages enabled that is not already in `projects.json` is
   added automatically under "More", using its GitHub description and a generated cover.

If the API cannot be reached, the hand-written entries still show.

## Editing `projects.json`

The key is the repository name. Every field is optional.

```json
"my-repo": {
  "title": "Shown as the card heading",
  "blurb": "One or two sentences.",
  "category": "Games",
  "tag": "Small label above the title",
  "image": "thumbs/my-repo.jpg",
  "url": "https://somewhere.else/ (defaults to /my-repo/ on this site)",
  "hidden": true,
  "lines": { "exclude": ["generated/*.html"], "include": { "scores/*.txt": "Score" } }
}
```

To keep an auto-discovered repository off the page without writing an entry for it, add its name to `"hide"`.

Images are 1200x750 JPEGs in `thumbs/`.

## Lines of code

Each card has a meter and a number: the project's lines of code. It is a poor measure, and not nothing.

**What is counted.** In the repository's default branch as it is on GitHub: the files git tracks that are source code
(TypeScript, JavaScript, HTML, CSS, shaders and so on, by extension), and in those, every line that is neither blank nor
only a comment. Vendored, minified and generated files are left out: anything under `node_modules`, `vendor`, `dist` or
`build`, any `*.min.*`, and any file whose lines are too long to have been typed. Markdown, JSON and other data are not
code and are not counted.

A project can adjust this with `"lines"` in `projects.json`. `exclude` leaves files out (Atelier's painting pages, which
a build script generates). `include` counts files the rules would miss, under the name given (Atelier's scores, written
by hand, one brushstroke a line). In the patterns, `*` stands for anything inside one folder name and `**` for anything.

**The meter** is logarithmic, as a level meter is: each block of six lights is ten times the one before, from 100 lines
at the left edge to a million at the right. Hovering it shows the languages.

**Where the numbers come from.** `lines.json`, written by `tools/count-lines.mjs` (Node 20+ and git, no dependencies).
The workflow in `.github/workflows/count-lines.yml` runs it every night, and whenever `projects.json` or the script
changes, and commits `lines.json` when a number has moved. To run it by hand:

```
node tools/count-lines.mjs            # count and write lines.json
node tools/count-lines.mjs --survey   # also print each project's languages, largest files and what was skipped
```

A project that is not in `lines.json` yet has no meter until the next count. GitHub pauses scheduled workflows in a
repository that has had no activity for 60 days; running the workflow once by hand starts it again.

## The look

A synthwave dusk, after the games it lists: a striped sun going down behind a grid, the name as a neon sign, cards with
cut corners. Everything is plain CSS and one inline SVG. The grid stands still (it moved at first, and that was a little
seasick-making). The only things that move are a rare flicker in the name and the meters lighting up once; with "reduce
motion" set, nothing does.

The two typefaces are served from `fonts/`, not from a font service: [Tilt Neon](https://github.com/googlefonts/Tilt-Fonts)
for the name and [Oxanium](https://github.com/sevmeyer/oxanium) for everything else, both under the SIL Open Font
License (the licence texts are next to them).
