/**
 * The parts of the theme the server needs: no React, so the root layout can use
 * them. See theme.ts.
 */
export const THEME_KEY = "parkfinder:theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/** The page background in each theme, for the browser's own bar. Matches globals.css. */
export const THEME_COLORS = { light: "#f5f7fa", dark: "#0c1422" };

/** Runs in the page head, before the first paint, so a dark phone never flashes white. */
export const themeScript = `(function(){var t;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}var d=t==="dark"||(t!=="light"&&!!window.matchMedia&&matchMedia("${DARK_QUERY}").matches);document.documentElement.setAttribute("data-theme",d?"dark":"light")})()`;
