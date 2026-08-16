// ---------------------------------------------------------------------------
// Point this at your GitHub repo's raw data files once it's set up. The app
// ships with a bundled copy of the data (in /data) so it works immediately
// and fully offline — this URL is only used to check for and pull *updates*
// after that. Leave it blank ("") to disable update-checking entirely and
// run purely on the bundled copy.
//
// Example, once you've pushed the data/ folder from this project to GitHub:
//   "https://raw.githubusercontent.com/<your-username>/<your-repo>/main/data"
// ---------------------------------------------------------------------------
const REMOTE_DATA_BASE_URL = "";

// How often (in hours) to re-check for updates once the app is open.
// Checking also always happens once, right when the app is opened.
const UPDATE_CHECK_INTERVAL_HOURS = 12;

// Exported for app.js
window.APP_CONFIG = { REMOTE_DATA_BASE_URL, UPDATE_CHECK_INTERVAL_HOURS };
