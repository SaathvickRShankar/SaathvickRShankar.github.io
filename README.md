# saathvickrshankar.github.io

Source for [saathvickrshankar.github.io](https://saathvickrshankar.github.io), the research page of Saathvick Ravi Shankar.

Plain HTML and CSS in `site/`, with a little optional JavaScript. Every push to `main` runs `scripts/check.mjs`
(placeholders, broken links, missing alt text, writing rules) and then deploys `site/` to GitHub Pages through
`.github/workflows/deploy.yml`.

To preview locally:

```
python -m http.server 8000 --directory site
```

The Literata font is used under the SIL Open Font License (`site/fonts/OFL.txt`).
