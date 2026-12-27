# Touchline stats

A sideline stat tracker for youth soccer, and the soccer sibling to Courtside stats. Run the clock, sub with two taps, log goals, shots, saves and cards by player, then copy a box score for the team group chat.

The whole app is `index.html`. There is no build step. Games and rosters stay on the phone unless you sign in with Google.

## Put it online with Vercel

1. Create a new GitHub repository and add everything in this folder, including the `api` folder.
2. At vercel.com/new, import the repository. Framework preset: **Other**. Leave the build command and output directory empty. Deploy.
3. Open the link in Safari (iPhone), then **Share > Add to Home Screen**. Open it once with a signal so the offline copy is saved.

## Turn on Sign in with Google

Touchline uses the same Google client ID as Courtside, so there is no new Google project. Google just needs to know the new address:

1. In Google Cloud Console, open **APIs & Services > Credentials** and tap the Courtside web client.
2. Under **Authorized JavaScript origins**, add the new site, for example `https://your-touchline-site.vercel.app`.
3. Under **Authorized redirect URIs**, add the same address twice: once with a `/` at the end and once without.
4. Save, and give it a few minutes.

Touchline then makes its own "Touchline stats season" Sheet and recap Docs. It can only open files it makes.

## Stay signed in for two hours

Google ends every sign-in after an hour. With this step, Touchline renews it quietly, so a sign-in lasts until two hours after it was last used.

1. In Google Cloud Console, open **APIs & Services > Credentials** and the same web client. Under **Client secrets**, copy the secret. If only part of it shows, tap **Add secret** and copy the new one right away.
2. In Vercel, open the project > **Settings > Environment Variables** and add `GOOGLE_CLIENT_SECRET` with that value.
3. **Deployments** > three dots on the newest one > **Redeploy**.
4. In Touchline, sign in again once. Setup should now say it stays signed in for two hours after you last use it.

Keep the secret in Vercel only. Never put it in GitHub, a text or `index.html`.

## Turn on handwriting for roster photos

In Vercel, open the project > **Settings > Environment Variables** and add `ANTHROPIC_API_KEY`. Set a monthly spend limit at console.anthropic.com. Optional: `SCAN_ALLOWED_EMAILS`, a comma-separated list of Google emails allowed to scan. Then redeploy. Never put the key in GitHub.

## Where the data lives

There is no shared database. Each phone keeps its own games and rosters. Whoever signs in gets their own Sheet and Docs in their own Google Drive, sent straight from their phone. `api/google.mjs` handles sign-in only: it never sees game data and stores nothing. The renewal pass is encrypted and kept in a locked cookie on that person's phone. Roster photos go to Claude to be read and are not kept by this site.
