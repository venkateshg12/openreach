import { driver } from "driver.js";

const KEY = "openreach:tour-done";

/** A five-stop first-run tour of the sidebar. Runs once per browser unless started from Settings. */
export function startTour(force = false) {
  if (!force && localStorage.getItem(KEY)) return;
  if (window.matchMedia("(max-width: 1023px)").matches) return; // the sidebar is hidden on small screens
  const tour = driver({
    showProgress: true,
    popoverClass: "openreach-tour",
    onDestroyed: () => localStorage.setItem(KEY, "1"),
    steps: [
      { element: '[data-tour="nav-dashboard"]', popover: { title: "Your day", description: "Drafts ready to send, sends against today's cap, and who is due a follow-up." } },
      { element: '[data-tour="nav-people"]', popover: { title: "People, ranked for you", description: "Every founder in the database, ranked by what you actually share with them: school, employer, sector, tech. Each reason shows its evidence." } },
      { element: '[data-tour="nav-messages"]', popover: { title: "Drafts you control", description: "Each draft uses only facts from your profile and theirs. Anything it can't back up is flagged before you send." } },
      { element: '[data-tour="nav-pipeline"]', popover: { title: "Track replies", description: "Drag a card when someone replies or books a call. Meetings show up on the calendar." } },
      { element: '[data-tour="nav-settings"]', popover: { title: "Connect Gmail", description: "Sends go from your own Gmail. In test mode every email comes to you, never to the founder." } },
    ],
  });
  tour.drive();
}
