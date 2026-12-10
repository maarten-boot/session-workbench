// Resizing a window from every side and corner (SPEC §4.7): where the
// mouse is, and the box after a drag. Used by ui.js resizable.

// EDGE is how close to a dialog's border (px) the mouse resizes it.
export const EDGE = 6;

// edgeAt is the border (n, s, e, w, or a corner such as nw) under the
// mouse at x, y near a dialog's box r, or '' elsewhere: within edge px on
// either side of it (outside it the mouse is over the backdrop, which a
// modal dialog gets the events of; inside, a scroll bar would take them).
// Corners take a larger zone, so they are easier to hit.
export function edgeAt(r, x, y, edge = EDGE) {
    const near = (a, b, k = 1) => Math.abs(a - b) <= edge * k;
    const corner = (cx, cy) => near(x, cx, 2) && near(y, cy, 2);
    if (x < r.left - edge || x > r.right + edge || y < r.top - edge || y > r.bottom + edge) return '';
    if (corner(r.left, r.top)) return 'nw';
    if (corner(r.right, r.top)) return 'ne';
    if (corner(r.left, r.bottom)) return 'sw';
    if (corner(r.right, r.bottom)) return 'se';
    return near(y, r.top) ? 'n' : near(y, r.bottom) ? 's' : near(x, r.left) ? 'w' : near(x, r.right) ? 'e' : '';
}

// resized is the box after dragging edge (from edgeAt) by dx, dy from box
// r: the dragged sides move, the others stay; not below min nor above
// max (width, height), and inside the window (vw, vh).
export function resized(r, edge, dx, dy, min, max, vw, vh) {
    let {left, top, right, bottom} = r;
    if (edge.includes('w')) left = Math.min(Math.max(0, left + dx, right - max.width), right - min.width);
    if (edge.includes('e')) right = Math.max(Math.min(vw, right + dx, left + max.width), left + min.width);
    if (edge.includes('n')) top = Math.min(Math.max(0, top + dy, bottom - max.height), bottom - min.height);
    if (edge.includes('s')) bottom = Math.max(Math.min(vh, bottom + dy, top + max.height), top + min.height);
    return {left, top, width: right - left, height: bottom - top};
}
