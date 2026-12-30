# El-Shaddai Church of God Foundations

[Live website](https://elshaddaichurchofgod.netlify.app/) · Indore, India

## Editing the website

| To change | Edit |
|---|---|
| Welcome, Sunday service and location | `index.html` |
| Home Groups | `home-groups/index.html` |
| Photos and their descriptions | `gallery/index.html` and `photos/` |
| Contact form | `reach-out/index.html` |
| Sermon cards and Latest Sermon link | Automatically read from YouTube by `netlify/functions/sermons.mjs` and `app.js` |
| Gmail drafts and gallery controls | `app.js` |
| Fonts, colours, layout and animation | `style.css` |
| Church logo | `emblem.svg` |

The header and footer appear in each of the four HTML files. Keep shared links consistent across all four.

## Changing photos

The main group photo is `photos/family.webp`. The alternate portrait and background use `photos/garden.webp`. Both use a 4:3 aspect ratio.

To replace an image in GitHub, open its folder, choose **Add file → Upload files**, upload the new photo with the same filename and format, then commit. Use photos approved for public sharing.

To add a gallery photo, upload it to `photos/`, copy a photo link and its image tag inside `gallery/index.html`, then update the link, image path, width, height and descriptions. The viewer picks up the new photo automatically.

## Preview and publish

From the project root run `python3 -m http.server 8000` and visit [localhost](http://localhost:8000/). Use `netlify dev` to preview the dynamic sermon cards. A plain static server shows the playlist link. The function sorts by YouTube publication time and caches results for ten minutes.

Netlify publishes the repository root automatically after a push or merge to `main`. Check [deployment status](https://app.netlify.com/projects/elshaddaichurchofgod/deploys) before reviewing the [live site](https://elshaddaichurchofgod.netlify.app/). Keep private files and credentials out of this public repository.

## Upcoming events

Use /admin/ to add an event, select a photo, enter the start and hide times in IST, and save a draft. Hide keeps an entry available for editing. Remove deletes the listing. Neither deletes previously published photos. Publish changes with a fine-grained GitHub token limited to this repository with Contents read and write. Never commit the token. The admin page is public, and GitHub checks write access. Only enter public event information. Drafts are held in the open tab.

Alternatively, edit events.json on main. Times use YYYY-MM-DDTHH:mm, India time. An empty array displays the no-events message. The site filters expired entries in the visitor's browser. Arrows activate for two or more visible events.
