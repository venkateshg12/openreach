/*
  Each deploy gives the page files new names and removes the old ones, so a tab opened before a deploy
  can't load the next page it visits. Reloading fetches the new version. At most one automatic reload
  per 30 s: if the file is still missing after that, something else is wrong and ErrorPage is shown.
 */
const KEY = "openreach:reloaded-at";
const MIN_GAP_MS = 30_000;

export const reloadOnNewVersion = () => {
  window.addEventListener("vite:preloadError", () => {
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < MIN_GAP_MS) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // storage blocked: without the guard a reload could loop, so leave it to ErrorPage
    }
    window.location.reload();
  });
};
