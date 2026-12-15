# TAHAnalyse Webhook Deployment

Server-side deployment script: [deploy_frontend.sh](deploy_frontend.sh).

## Expected Server Folder Layout
* `/opt/algohopper/test/frontend/` (for `dev` branch — auto-deployed on push)
  * `.env` (your `VITE_*` variables for test)
  * `source/` (`git clone` of `FixtureappsGit/TAHAnalyse.git`, branch `dev`)
  * `releases/` (keeps last 3 built versions as backup)
  * `current` (symlink to active release — point Nginx `root` here)
* `/opt/algohopper/prod/frontend/` (for `main` branch — prebuild on push, deploy on manual trigger)
  * `.env` (your `VITE_*` variables for prod)
  * `source/` (`git clone` of `FixtureappsGit/TAHAnalyse.git`, branch `main`)
  * `releases/` (keeps last 3 built versions as backup)
  * `current` (symlink to active release — point Nginx `root` here)

See `FAQ/deploy/README.md` for webhook listener, Nginx, and GitHub webhook setup.
