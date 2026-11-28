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
