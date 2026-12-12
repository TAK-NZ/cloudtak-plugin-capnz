import type { Alert, Info } from './parse.ts';
import { duration } from './format.ts';

/** Where an alert is in time. `none` is an alert with no time at all that is still in force */
export type Phase = 'upcoming' | 'active' | 'expired';

export interface Timing {
    phase: Phase;
    /** What to tell the reader, in a line: `Starts in 39 minutes` */
    text: string;
    /** When it starts, and when it ends if it does, in milliseconds */
    start: number;
    end?: number;
}

/** When an alert starts: its onset, else its effective time, else when it was sent */
export function startOf(alert: Alert, info: Info): number | undefined {
    return info.onset ?? info.effective ?? alert.sent;
}

/** Where an info block is in time at `now`, and what to say of it */
export function timingOf(alert: Alert, info: Info, now: number): Timing | undefined {
    const start = startOf(alert, info);
    if (start === undefined) return undefined;
    const end = info.expires;
    if (end !== undefined && end <= now) {
        return { phase: 'expired', text: `Expired ${duration(now - end)} ago`, start, end };
    }
    if (start > now) {
        return { phase: 'upcoming', text: `Starts in ${duration(start - now)}`, start, end };
    }
    if (end !== undefined) {
        return { phase: 'active', text: `In effect · ends in ${duration(end - now)}`, start, end };
    }
    return { phase: 'active', text: `In effect · no end time given`, start };
}

/**
 * The timeline of an info block as fractions of its width: when it was issued, when it starts and ends, and now. Undefined when there is
 * no end to draw it to
 */
export function timelineOf(alert: Alert, info: Info, now: number): { issued: number; start: number; end: number; now: number; from: number; to: number } | undefined {
    const start = startOf(alert, info);
    const end = info.expires;
    if (start === undefined || end === undefined || end <= (alert.sent ?? start)) return undefined;
    const from = Math.min(alert.sent ?? start, start);
    const span = end - from;
    const at = (t: number) => Math.min(1, Math.max(0, (t - from) / span));
    return { issued: at(alert.sent ?? from), start: at(start), end: 1, now: at(now), from, to: end };
}

/** The info blocks of one language, in the order the publisher gave them */
export function infosOf(alert: Alert, language: string | undefined): Info[] {
    return alert.infos.filter((i) => i.language === language);
}

/** The languages of an alert, in the order the publisher gave them. One means there is nothing to switch */
export function languagesOf(alert: Alert): Array<string | undefined> {
    return [...new Set(alert.infos.map((i) => i.language))];
}

/** The names in an area description. A list such as NEMA's zones (`TS01: North Cape; TS02: Whangarei`) is split on `;`, and a description that is a sentence is one name */
export function areaNames(description: string | undefined): string[] {
    return (description ?? '').split(';').map((n) => n.trim()).filter(Boolean);
}

/** The names of every area of an info block, and how many areas the publisher drew */
export function areasOf(info: Info): { names: string[]; polygons: number } {
    return {
        names: info.areas.flatMap((a) => areaNames(a.description)),
        polygons: info.areas.reduce((sum, a) => sum + a.polygons, 0),
    };
}
