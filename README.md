# RISE: From Lazy to Leader

A personal phone app. Plain HTML, CSS and JavaScript. It works offline, installs to your home screen, and keeps all data on your phone. No account, no server.

## Files
| File | What it is |
|---|---|
| `index.html` | App shell and bottom tabs |
| `styles.css` | Dark oxblood and gold theme |
| `app.js` | All features. Data is saved in the phone's local storage under `rise.v1` |
| `manifest.webmanifest` | Makes it installable |
| `sw.js` | Service worker that caches the app for offline use |
| `icons/` | Home-screen icons |

## Put it online free with GitHub Pages
1. Create a free account at https://github.com.
2. Click **+** (top right), then **New repository**. Name it `rise`, set it to **Public**, and click **Create repository**.
3. On the new repo page, click **uploading an existing file**. Drag in **everything inside this folder**: `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, `README.md`, and the whole `icons` folder. Click **Commit changes**.
   - `index.html` must sit at the top level of the repo, not inside a subfolder.
4. Go to **Settings**, then **Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then click **Save**.
5. Wait 1 to 2 minutes and refresh that page. Your link appears: `https://YOUR-USERNAME.github.io/rise/`

## Install on your phone
- **Android (Chrome):** open the link, tap **⋮**, then **Install app** (or **Add to Home screen**). You can also use the Install button in Rise's Settings.
- **iPhone (Safari only):** open the link, tap **Share**, then **Add to Home Screen**.

Open it once while you're online. After that it works with no connection.

## Updating the app later
1. Edit the files and upload the changed ones to the repo again (they replace the old ones).
2. In `sw.js`, change `const CACHE = 'rise-v1'` to `'rise-v2'` (then `v3`, and so on) and upload that too.
3. On the phone, open the app, close it, and open it again. The new version loads.

Your data is not affected by updates. It lives on the phone, not on GitHub.

## Your data
- It's stored only in that browser on that phone. Uninstalling the app or clearing the browser's site data erases it.
- **Settings, then Export** saves a `rise-backup-DATE.json` file. Keep it in Drive or email it to yourself. **Import** restores it, including on a new phone.
- Note for iPhone: the home-screen app and Safari keep separate storage. Always use the home-screen icon.

## Good to know
- The focus timer keeps correct time even if the screen locks. It only beeps and vibrates while the app is open, because phones don't let a web app alert you from the background. The app tries to keep the screen on during a block.
- A day ends at midnight on your phone's clock. A day turns gold when every non-negotiable is checked.
- The fear task resets every Monday.
