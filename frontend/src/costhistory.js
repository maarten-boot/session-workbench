// A session's cost over time (SPEC F18a): per day, ISO week and month, like
// the round-robin archives of RRD (finer for the recent past), and whether
// it is rising, falling or steady. days maps "YYYY-MM-DD" to dollars (days
// without replies are left out); end is the last day shown (today).

import {dollars} from './cost.js';

const DAY = 86400000;

// dayMs and dayText turn a day into milliseconds (UTC midnight) and back:
// whole days, no time zone or summer time in between.
export const dayMs = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
export const dayText = ms => new Date(ms).toISOString().slice(0, 10);

// localDay is today's date where the user is.
export function localDay(now = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const sum = (days, from, to) => Object.entries(days ?? {})
    .filter(([d]) => d >= from && d <= to).reduce((a, [, v]) => a + v, 0);

// daily: the last n days up to end, oldest first.
export function daily(days, end, n) {
    const e = dayMs(end);
    return Array.from({length: n}, (_, i) => {
        const d = dayText(e - (n - 1 - i) * DAY);
        return {label: d, from: d, to: d, cost: days?.[d] ?? 0};
    });
}

// weekly: the last n ISO weeks (Monday to Sunday), the one of end last
// (not over yet); a week is labelled by its Monday.
export function weekly(days, end, n) {
    const e = dayMs(end);
    const monday = e - ((new Date(e).getUTCDay() + 6) % 7) * DAY;
    return Array.from({length: n}, (_, i) => {
        const from = dayText(monday - (n - 1 - i) * 7 * DAY);
        const to = dayText(dayMs(from) + 6 * DAY);
        return {label: `week of ${from}`, from, to, cost: sum(days, from, to)};
    });
}

// monthly: every month from the first with a reply to the one of end
// (just that one when there is none).
export function monthly(days, end) {
    const first = Object.keys(days ?? {}).filter(d => (days[d] ?? 0) > 0).sort()[0] ?? end;
    let y = +first.slice(0, 4), m = +first.slice(5, 7);
    const ey = +end.slice(0, 4), em = +end.slice(5, 7);
    const out = [];
    while (y < ey || (y === ey && m <= em)) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        out.push({label: key, from: `${key}-01`, to: `${key}-31`, cost: sum(days, `${key}-01`, `${key}-31`)});
        if (++m > 12) {
            m = 1;
            y++;
        }
    }
    return out;
}

// STEADY: a change within this share of the weeks before counts as steady.
export const STEADY = 0.15;

// trend compares the last 4 weeks (28 days up to end) with the 4 before:
// {kind, text, last, prev}; kind is rising, falling, steady, new (nothing
// before) or unused (nothing in either).
export function trend(days, end) {
    const e = dayMs(end);
    const last = sum(days, dayText(e - 27 * DAY), end);
    const prev = sum(days, dayText(e - 55 * DAY), dayText(e - 28 * DAY));
    const r = {last, prev};
    if (prev <= 0 && last <= 0) return {...r, kind: 'unused', text: 'not used'};
    if (prev <= 0) return {...r, kind: 'new', text: 'new'};
    const pct = Math.round((last - prev) / prev * 100);
    if (Math.abs(last - prev) <= STEADY * prev) return {...r, kind: 'steady', text: 'steady'};
    return last > prev ? {...r, kind: 'rising', text: `rising +${pct}%`} : {...r, kind: 'falling', text: `falling ${pct}%`};
}

// trendTitle says in full what trend compared.
export function trendTitle(t) {
    return `Last 4 weeks ${dollars(t.last)}, the 4 before ${dollars(t.prev)}` +
        (t.kind === 'steady' ? ` (within ±${STEADY * 100}%)` : '');
}

const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, ...kids) => {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
};

// barChart draws bars as an SVG picture: one bar per entry, its date and
// cost in its tooltip; with labels, the highest amount at the top and the
// first and last entry's label below. Colours come from the CSS classes.
export function barChart(bars, {width, height, labels = false, name = ''}) {
    const top = labels ? 16 : 1, bottom = labels ? 16 : 1;
    const h = height - top - bottom;
    const max = Math.max(...bars.map(b => b.cost), 0);
    const step = width / Math.max(bars.length, 1);
    const svg = svgEl('svg', {width, height, viewBox: `0 0 ${width} ${height}`, class: 'cost-chart' + (labels ? '' : ' small'),
        role: 'img', 'aria-label': `${name}: ${bars.length} bars, highest ${dollars(max)}`});
    bars.forEach((b, i) => {
        const bh = max > 0 ? Math.max(b.cost > 0 ? 1 : 0, b.cost / max * h) : 0;
        const x = i * step + (step > 4 ? 1 : 0);
        // A bar's full height takes the mouse, so a low one shows its tooltip too.
        svg.append(svgEl('rect', {x, y: top, width: Math.max(step - (step > 4 ? 2 : 0), 1), height: h, class: 'hit'},
            svgEl('title', {}, `${b.label}: ${dollars(b.cost)}`)));
        if (bh > 0) svg.append(svgEl('rect', {x, y: top + h - bh, width: Math.max(step - (step > 4 ? 2 : 0), 1), height: bh, class: 'bar'},
            svgEl('title', {}, `${b.label}: ${dollars(b.cost)}`)));
    });
    svg.append(svgEl('line', {x1: 0, x2: width, y1: top + h + 0.5, y2: top + h + 0.5, class: 'base'}));
    if (labels) {
        svg.append(svgEl('text', {x: 0, y: 11, class: 'label'}, `highest ${dollars(max)}`));
        if (bars.length) {
            svg.append(svgEl('text', {x: 0, y: height - 3, class: 'label'}, bars[0].label));
            svg.append(svgEl('text', {x: width, y: height - 3, class: 'label', 'text-anchor': 'end'}, bars.at(-1).label));
        }
    }
    return svg;
}
