/**
 * Cross-component UI intents.
 *
 * The home page's Quick Start cards live inside `HomeLineageExperience`, while
 * the clan dialog is owned by the `SiteChrome` shell that wraps them. A DOM
 * event keeps the child from having to know about its parent's state.
 */
export const CREATE_CLAN_EVENT = "clanroots:create-clan";

/** Ask the shell to open the clan dialog on its "Create Clan" tab. */
export function requestCreateClan() {
  window.dispatchEvent(new CustomEvent(CREATE_CLAN_EVENT));
}

export const ROUTE_TRANSITION_EVENT = "clanroots:route-transition";

export interface RouteTransitionDetail {
  /** headline shown on the loading screen, e.g. "Opening The Santos Clan…" */
  label?: string;
}

/**
 * Ask the shell to show the full-screen loading overlay NOW, for a navigation
 * that code (not a link click) is about to start — e.g. switching clans. It
 * clears itself when the route actually changes.
 */
export function startRouteTransition(detail: RouteTransitionDetail = {}) {
  window.dispatchEvent(
    new CustomEvent<RouteTransitionDetail>(ROUTE_TRANSITION_EVENT, { detail })
  );
}
