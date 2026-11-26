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
  "hidden": true
}
```

To keep an auto-discovered repository off the page without writing an entry for it, add its name to `"hide"`.

Images are 1200x750 JPEGs in `thumbs/`.
