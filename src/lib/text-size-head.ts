/**
 * The parts of how the app looks that the server needs: no React, so the root
 * layout can use them. See text-size.ts.
 */
export const TEXT_SIZE_KEY = "parkfinder:text-size";

/**
 * Runs in the page head, before the first paint, so large text never appears
 * a moment late (and normal text never starts large).
 */
export const textSizeScript = `(function(){var s;try{s=localStorage.getItem("${TEXT_SIZE_KEY}")}catch(e){}if(s==="large")document.documentElement.setAttribute("data-text-size","large")})()`;
