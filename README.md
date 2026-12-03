# Rerun

A personal classic-telly app. It has two sources:

- **Channel 4 programmes** (Peep Show, Father Ted, The IT Crowd, Spaced, Taskmaster, Queer as Folk, Grand Designs, Time Team and more). These play from their official YouTube channels.
- **Public-domain films and old TV** from the Internet Archive: classic TV, feature films, silent cinema, sci-fi and horror, cartoons and public information films.

It also has:

- **Browse**, with filters for genre, type, decade, length, rating and source, and several ways to sort.
- **Creative Commons films** from the Internet Archive, whose makers let anyone share them.
- **Watch free elsewhere**, with links to the free film sections of BBC iPlayer, Channel 4, ITVX, TPTV Encore and Tubi, plus British Pathé's newsreels.
- **TMDB ratings and pictures** once you add your own free TMDB key on the Settings page (the gear icon). The key is saved only in that browser, never in the site's code.
- **Add from YouTube**: paste a link on the My list page to save any YouTube video that allows embedding.

It remembers where you got to in each episode and keeps a "My list". Both are saved in the browser you're using, so your laptop and phone each keep their own.

## Files

| File | What it is |
|---|---|
| `index.html` | The page |
| `styles.css` | The look |
| `app.js` | Everything the app does |
| `shows.js` | The list of Channel 4 programmes and episodes |
| `tmdb-logo.svg` | TMDB's logo, which their terms ask apps to show |

There's no build step and no server code. Any static web host will run it.

## Putting it online (free)

The YouTube player needs a real web address, so the app won't play videos if you just double-click `index.html`. Use one of these:

**Netlify (easiest)**
1. Unzip the folder.
2. Sign in at netlify.com with a free account.
3. Choose to deploy manually, then drag the `rerun` folder onto the page.
4. Netlify gives you a web address. Open it on your laptop and phone, and on your phone add it to your home screen.

**GitHub Pages**
1. Create a new public repository and upload the four files.
2. In the repository, go to Settings → Pages, choose "Deploy from a branch", pick `main`, and save.
3. After a minute or so the site is live at `https://<your-username>.github.io/<repository-name>/`.

## Good to know

- The Channel 4 episode list is a snapshot taken in December 2026. If a channel removes a video, Rerun shows a "Watch on YouTube" button instead of the player. Ask Claude to refresh `shows.js` whenever you want new series added.
- Some Channel 4 uploads on YouTube are only available in the UK and Ireland.
- Public-domain and Creative Commons marks on the Internet Archive are set by the people who upload each item. Rerun only shows public-domain items made before 1978 to weed out mislabelled modern films, but a few may still be wrong, and US public domain isn't always UK public domain.
- Ratings are the Internet Archive's own viewer reviews, so Channel 4 shows don't have them. Running times come from each item's listing, and some items have none.
- Archive rows and search results load live, so they're always up to date.

- TMDB ratings are matched to Archive films by title and year. Rarer films may have no match, and Rerun only shows a TMDB score when at least five people have rated it.
