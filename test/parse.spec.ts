import { describe, expect, it } from 'vitest';
import metservice from './fixtures/metservice-orange.json';
import watch from './fixtures/metservice-watch.json';
import unsigned from './fixtures/metservice-unsigned.json';
import tampered from './fixtures/metservice-tampered.json';
import nema from './fixtures/nema-tsunami.json';
import twoLanguages from './fixtures/synthetic-two-languages.json';
import minimal from './fixtures/synthetic-minimal.json';
import twoParts from './fixtures/synthetic-two-parts.json';
import { hasCap, isUnsupported, parseCap } from '../lib/parse.ts';
import type { Alert } from '../lib/parse.ts';
import { categoryName, defaultLanguage, hint, languageName, signatureNote } from '../lib/labels.ts';
import { duration, formatDate, formatWhen, relative } from '../lib/format.ts';
import { areaNames, areasOf, infosOf, languagesOf, startOf, timelineOf, timingOf } from '../lib/state.ts';

const props = (feature: { properties: unknown }) => structuredClone(feature.properties) as Record<string, unknown>;
const element = (p: Record<string, unknown>) => (p.extensions as Record<string, Record<string, unknown>>).cap;

function alertOf(p: Record<string, unknown>): Alert {
    const result = parseCap(p);
    if (!result || isUnsupported(result)) throw new Error('not an alert');
    return result.alert;
}

describe('hasCap', () => {
    it('is true for a marker with the element, false for any other', () => {
        expect(hasCap(props(metservice))).toBe(true);
        expect(hasCap({})).toBe(false);
        expect(hasCap({ extensions: {} })).toBe(false);
        expect(hasCap({ extensions: { avalanche: { _attributes: { version: '1' } } } })).toBe(false);
        expect(hasCap({ extensions: { cap: 'text' } })).toBe(false);
    });
});

describe('parseCap', () => {
    it('reads the MetService alert as the ETL made it and CloudTAK carried it', () => {
        const alert = alertOf(props(metservice));
        expect(alert).toMatchObject({
            identifier: '2.49.0.0.554.0.severeweather.nz.20260417084015053.11',
            sender: 'https://www.metservice.com',
            msgType: 'Update',
            status: 'Actual',
            highPriority: false,
            signature: 'valid',
            channel: 'Metservice Public CAP Alerts',
        });
        expect(alert.sent).toBe(Date.parse('2026-04-17T08:40:15.000Z'));
        expect(alert.certificateExpires).toBe(Date.parse('2026-10-20T22:45:56.000Z'));
        expect(alert.rights).toMatch(/Creative Commons BY 4.0/);
        expect(alert.references).toEqual([{ identifier: '2.49.0.0.554.0.severeweather.nz.20260416215217405.9', sent: Date.parse('2026-04-16T21:52:17.000Z') }]);
        expect(alert.infos).toHaveLength(1);
        const [info] = alert.infos;
        expect(info).toMatchObject({
            categories: ['Met'], event: 'rain', urgency: 'Future', severity: 'Moderate', certainty: 'Likely', responseTypes: ['Monitor'],
            senderName: 'Meteorological Service of New Zealand Limited', colour: '#FF8918', colourName: 'Orange', chanceOfUpgrade: 'Low',
            headline: 'Heavy Rain Warning - Orange',
        });
        expect(info.onset).toBe(Date.parse('2026-04-17T22:00:00.000Z'));
        expect(info.expires).toBe(Date.parse('2026-04-18T17:00:00.000Z'));
        expect(info.nextUpdate).toBe(Date.parse('2026-04-17T22:00:00.000Z'));
        expect(info.web).toBe('https://metservice.com/warnings/home');
        expect(info.instruction).toMatch(/^Action: Clear your drains/);
        expect(info.description).toMatch(/^Expect 80 to 110 mm of rain/);
        expect(info.areas).toEqual([{ description: 'Taranaki north of about Eltham, also the King Country', polygons: 1, circles: 0 }]);
    });

    it('reads the NEMA alert: high priority, no onset, no instruction, and the colour of its severity', () => {
        const alert = alertOf(props(nema));
        expect(alert.highPriority).toBe(true);
        expect(alert.sender).toBe('emergency.management@nema.govt.nz');
        const [info] = alert.infos;
        expect(info.language).toBe('en-US');
        expect(info.event).toBe('Alert');
        expect(info.onset).toBeUndefined();
        expect(info.effective).toBe(Date.parse('2025-07-30T04:13:11.000Z'));
        expect(info.instruction).toBeUndefined();
        expect(info.colour).toBe('#FF181E');
        expect(info.areas).toHaveLength(1);
        expect(info.areas[0].polygons).toBe(46);
        expect(info.description).toMatch(/^TSUNAMI ADVISORY/);
    });

    it('reads a publisher that gives only what CAP requires', () => {
        const alert = alertOf(props(minimal));
        expect(alert.infos).toHaveLength(1);
        const [info] = alert.infos;
        expect(info.language).toBeUndefined();
        expect(info.expires).toBeUndefined();
        expect(info.onset).toBeUndefined();
        expect(info.responseTypes).toEqual([]);
        expect(info.instruction).toBeUndefined();
        expect(info.areas).toEqual([{ description: 'Desert Road, between Waiouru and Turangi', polygons: 0, circles: 0 }]);
        expect(alert.references).toEqual([]);
    });

    it('reads two languages, and two parts of one language', () => {
        expect(alertOf(props(twoLanguages)).infos.map((i) => i.language)).toEqual(['en-NZ', 'mi-NZ']);
        expect(alertOf(props(twoLanguages)).infos[1].headline).toBe('Te waipuke e tūmanakohia ana');
        expect(alertOf(props(twoParts)).infos.map((i) => i.severity)).toEqual(['Moderate', 'Severe']);
    });

    it('reads each state of the signature', () => {
        expect(alertOf(props(unsigned)).signature).toBe('none');
        expect(alertOf(props(unsigned)).certificateExpires).toBeUndefined();
        expect(alertOf(props(metservice)).signature).toBe('valid');
        expect(alertOf(props(watch)).signature).toBe('valid');
        expect(alertOf(props(tampered)).signature).toBe('invalid');
        for (const state of ['expired', 'unverified']) {
            const p = props(metservice);
            (element(p)._attributes as Record<string, unknown>).signature = state;
            expect(alertOf(p).signature, state).toBe(state);
        }
    });

    it('treats a state it does not know as not checked, and a missing one as not signed', () => {
        const p = props(metservice);
        (element(p)._attributes as Record<string, unknown>).signature = 'verified';
        expect(alertOf(p).signature, 'a state of an earlier version').toBe('unverified');
        (element(p)._attributes as Record<string, unknown>).signature = 'bulletproof';
        expect(alertOf(p).signature).toBe('unverified');
        delete (element(p)._attributes as Record<string, unknown>).signature;
        expect(alertOf(p).signature).toBe('none');
    });

    it('reads one info block, one area and one reference as lists of one, as XML gives them back', () => {
        const p = props(metservice);
        expect(Array.isArray(element(p).info)).toBe(false);
        expect(Array.isArray(element(p).reference)).toBe(false);
        expect(alertOf(p).infos).toHaveLength(1);
        expect(alertOf(p).references).toHaveLength(1);
    });

    it('leaves out what is missing, and reads the rest', () => {
        const p = props(metservice);
        const info = element(p).info as { _attributes: Record<string, unknown>; headline?: unknown; area?: unknown };
        delete info.headline;
        delete info.area;
        info._attributes.onset = 'tomorrow-ish';
        info._attributes.expires = '';
        const [read] = alertOf(p).infos;
        expect(read.headline).toBeUndefined();
        expect(read.areas).toEqual([]);
        expect(read.onset).toBeUndefined();
        expect(read.expires).toBeUndefined();
        expect(read.severity).toBe('Moderate');
    });

    it('uses a colour only when it is a hex colour', () => {
        for (const colour of ['red', 'url(javascript:x)', '#12345', '#GGGGGG', 'FF0000', '#ff0000; background: red']) {
            const p = props(metservice);
            (element(p).info as { _attributes: Record<string, unknown> })._attributes.colour = colour;
            expect(alertOf(p).infos[0].colour, colour).toBeUndefined();
        }
        const p = props(metservice);
        (element(p).info as { _attributes: Record<string, unknown> })._attributes.colour = '#aBc123';
        expect(alertOf(p).infos[0].colour).toBe('#aBc123');
    });

    it('offers a link to the publisher only when it is an https link', () => {
        for (const web of ['http://example.invalid/', 'javascript:alert(1)', 'data:text/html,x', '//example.invalid/', 'not a url', 'ftp://example.invalid/']) {
            const p = props(metservice);
            (element(p).info as { _attributes: Record<string, unknown> })._attributes.web = web;
            expect(alertOf(p).infos[0].web, web).toBeUndefined();
        }
    });

    it('says which version it cannot read', () => {
        const p = props(metservice);
        (element(p)._attributes as Record<string, unknown>).version = '2';
        const result = parseCap(p);
        expect(result && isUnsupported(result) && result.unsupportedVersion).toBe('2');
        delete (element(p)._attributes as Record<string, unknown>).version;
        const unknown = parseCap(p);
        expect(unknown && isUnsupported(unknown) && unknown.unsupportedVersion).toBe('unknown');
    });

    it('is undefined for a marker that is not an alert', () => {
        expect(parseCap({})).toBeUndefined();
    });
});

describe('labels', () => {
    it('names the categories, and leaves one it does not know as it is', () => {
        expect(categoryName('Met')).toBe('Meteorological');
        expect(categoryName('Geo')).toBe('Geophysical');
        expect(categoryName('Zzz')).toBe('Zzz');
    });

    it('says what a value means, and nothing about one it does not know', () => {
        expect(hint('urgency', 'Immediate')).toBe('Act now');
        expect(hint('severity', 'Severe')).toBe('Significant threat');
        expect(hint('certainty', 'Likely')).toBe('More than 50%');
        expect(hint('response', 'Monitor')).toBe('Watch for updates');
        expect(hint('response', 'Dance')).toBeUndefined();
        expect(hint('urgency', undefined)).toBeUndefined();
    });

    it('names languages', () => {
        expect(languageName('en-NZ')).toBe('English');
        expect(languageName('mi-NZ')).toBe('Te reo Māori');
        expect(languageName('mi')).toBe('Te reo Māori');
        expect(languageName(undefined)).toBe('Alert');
    });

    it('opens on the language of the device, else English, else the first', () => {
        const infos = alertOf(props(twoLanguages)).infos;
        expect(defaultLanguage(infos, 'mi-NZ')).toBe('mi-NZ');
        expect(defaultLanguage(infos, 'en-US')).toBe('en-NZ');
        expect(defaultLanguage(infos, 'fr-FR')).toBe('en-NZ');
        expect(defaultLanguage(infos, undefined)).toBe('en-NZ');
        expect(defaultLanguage([{ ...infos[1] }], 'de')).toBe('mi-NZ');
        expect(defaultLanguage([], 'en')).toBeUndefined();
    });

    it('says what the signature means, in a line, and nothing for an alert that is not signed', () => {
        expect(signatureNote(alertOf(props(unsigned)))).toBeUndefined();
        expect(signatureNote(alertOf(props(nema)))).toBeUndefined();
        expect(signatureNote(alertOf(props(metservice)))).toEqual({ text: 'Signature matches the alert', tone: 'ok' });
        expect(signatureNote(alertOf(props(tampered)))).toEqual({ text: 'The signature does not match this alert', tone: 'bad' });
        const p = props(metservice);
        (element(p)._attributes as Record<string, unknown>).signature = 'unverified';
        expect(signatureNote(alertOf(p))).toEqual({ text: 'The signature could not be checked', tone: 'quiet' });
    });

    it('says when the certificate of a signature that matches was out of date, and till when it was valid', () => {
        const p = props(metservice);
        (element(p)._attributes as Record<string, unknown>).signature = 'expired';
        const note = signatureNote(alertOf(p));
        expect(note?.tone).toBe('warn');
        expect(note?.text).toContain('Signature matches the alert, but its certificate was out of date when it was sent');
        expect(note?.text).toContain(`valid until ${formatDate(Date.parse('2026-10-20T22:45:56.000Z'))}`);
        delete (element(p)._attributes as Record<string, unknown>).certificateExpires;
        expect(signatureNote(alertOf(p))?.text).not.toContain('valid until');
    });
});

describe('state', () => {
    const alert = alertOf(props(metservice));
    const [info] = alert.infos;
    // 2026-04-17 21:00 NZST: the warning starts at 10:00 the next morning
    const BEFORE = Date.parse('2026-04-17T09:00:00Z');

    it('says an alert starts at its onset, else its effective time, else when it was sent', () => {
        expect(startOf(alert, info)).toBe(info.onset);
        expect(startOf(alertOf(props(nema)), alertOf(props(nema)).infos[0])).toBe(Date.parse('2025-07-30T04:13:11.000Z'));
        const min = alertOf(props(minimal));
        expect(startOf(min, min.infos[0])).toBe(min.sent);
    });

    it('says where an alert is in time, and for how long', () => {
        expect(timingOf(alert, info, BEFORE)).toMatchObject({ phase: 'upcoming', text: 'Starts in 13 hours' });
        expect(timingOf(alert, info, Date.parse('2026-04-18T00:00:00Z'))).toMatchObject({ phase: 'active', text: 'In effect · ends in 17 hours' });
        expect(timingOf(alert, info, Date.parse('2026-04-19T17:00:00Z'))).toMatchObject({ phase: 'expired', text: 'Expired 24 hours ago' });
        const min = alertOf(props(minimal));
        expect(timingOf(min, min.infos[0], min.sent! + 41 * 60000)).toMatchObject({ phase: 'active', text: 'In effect · no end time given' });
    });

    it('draws a timeline from when the alert was sent to when it ends, with now inside it', () => {
        const line = timelineOf(alert, info, BEFORE)!;
        expect(line.issued).toBe(0);
        expect(line.end).toBe(1);
        expect(line.start).toBeGreaterThan(0.2);
        expect(line.start).toBeLessThan(1);
        expect(line.now).toBeGreaterThan(0);
        expect(line.now).toBeLessThan(line.start);
        // Before it was sent and after it ends, now is at the edge
        expect(timelineOf(alert, info, 0)!.now).toBe(0);
        expect(timelineOf(alert, info, Date.parse('2030-01-01'))!.now).toBe(1);
    });

    it('has no timeline for an alert with no end', () => {
        const min = alertOf(props(minimal));
        expect(timelineOf(min, min.infos[0], min.sent!)).toBeUndefined();
    });

    it('groups info blocks by language, in the order given', () => {
        const alerts = alertOf(props(twoLanguages));
        expect(languagesOf(alerts)).toEqual(['en-NZ', 'mi-NZ']);
        expect(infosOf(alerts, 'mi-NZ')).toHaveLength(1);
        expect(infosOf(alertOf(props(twoParts)), 'en-NZ')).toHaveLength(2);
        expect(languagesOf(alertOf(props(minimal)))).toEqual([undefined]);
        expect(infosOf(alertOf(props(minimal)), undefined)).toHaveLength(1);
    });

    it('splits the zones of NEMA into names, and leaves a sentence as one', () => {
        const names = areasOf(alertOf(props(nema)).infos[0]);
        expect(names.names).toHaveLength(46);
        expect(names.names[0]).toBe('TS01: North Cape');
        expect(names.polygons).toBe(46);
        expect(areaNames('Taranaki north of about Eltham, also the King Country')).toEqual(['Taranaki north of about Eltham, also the King Country']);
        expect(areaNames(undefined)).toEqual([]);
        expect(areaNames(' ; ;')).toEqual([]);
    });
});

describe('format', () => {
    const NOW = Date.parse('2026-12-12T04:21:00Z');

    it('says how long, floored', () => {
        expect(duration(30 * 1000)).toBe('less than a minute');
        expect(duration(12 * 60 * 1000)).toBe('12 minutes');
        expect(duration(61 * 60 * 1000)).toBe('1 hour');
        expect(duration(47 * 3600 * 1000 + 59 * 60000)).toBe('47 hours');
        expect(duration(49 * 3600 * 1000)).toBe('2 days');
        expect(duration(-3 * 3600 * 1000)).toBe('3 hours');
    });

    it('says how long ago and how long to go', () => {
        expect(relative(NOW - 20 * 1000, NOW)).toBe('just now');
        expect(relative(NOW - 22 * 3600 * 1000, NOW)).toBe('22 hours ago');
        expect(relative(NOW + 3 * 24 * 3600 * 1000, NOW)).toBe('in 3 days');
    });

    it('writes a date', () => {
        expect(formatDate(Date.parse('2026-10-20T22:45:56Z'), 'UTC')).toBe(new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date('2026-10-20')));
        expect(formatDate(Date.parse('2026-10-20T22:45:56Z'), 'Pacific/Auckland')).toContain('21');
    });

    it('writes a time in the time zone it is given', () => {
        expect(formatWhen(Date.parse('2026-12-12T04:21:00Z'), 'Pacific/Auckland')).toBe('Sat 12 Dec, 17:21');
        expect(formatWhen(Date.parse('2026-12-12T04:21:00Z'), 'UTC')).toBe('Sat 12 Dec, 04:21');
    });
});
