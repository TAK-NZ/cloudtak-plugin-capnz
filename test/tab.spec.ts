import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';
import metservice from './fixtures/metservice-orange.json';
import watch from './fixtures/metservice-watch.json';
import unsigned from './fixtures/metservice-unsigned.json';
import tampered from './fixtures/metservice-tampered.json';
import nema from './fixtures/nema-tsunami.json';
import twoLanguages from './fixtures/synthetic-two-languages.json';
import minimal from './fixtures/synthetic-minimal.json';
import twoParts from './fixtures/synthetic-two-parts.json';
import CapTab from '../lib/CapTab.vue';
import plugin from '../index.ts';

// The times of each fixture: the MetService warning is sent on 17 Apr 08:40Z, starts that night at 22:00Z and ends the next day at 17:00Z
const MS_NOW = Date.parse('2026-04-17T09:00:00Z');
const NEMA_NOW = Date.parse('2025-07-30T05:00:00Z');
const OTHER_NOW = Date.parse('2026-12-12T04:00:00Z');

type Fixture = { id: string; properties: unknown };
const feature = (fixture: Fixture) => ({ id: fixture.id, properties: structuredClone(fixture.properties) as Record<string, unknown> });
const element = (f: { properties: Record<string, unknown> }) => (f.properties.extensions as Record<string, { _attributes: Record<string, unknown>; info: unknown }>).cap;
const mountAt = (fixture: Fixture, now: number, prepare?: (f: ReturnType<typeof feature>) => void) => {
    vi.setSystemTime(now);
    const f = feature(fixture);
    prepare?.(f);
    return mount(CapTab, { props: { feature: f } });
};

describe('CapTab', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        // The time zone is the device's, so the text of a time is not asserted, only what is said about it
        vi.stubGlobal('navigator', { language: 'en-NZ' });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it('MetService: who, what, when, what to do, where and how serious', () => {
        const wrapper = mountAt(metservice, MS_NOW);
        const text = wrapper.text();
        expect(text).toContain('Meteorological Service of New Zealand Limited');
        expect(text).toContain('Heavy Rain Warning - Orange');
        expect(text).toContain('Meteorological · rain');
        expect(text).toContain('Moderate');
        expect(text).toContain('Update · replaces the alert sent');
        expect(text).toContain('Chance of upgrade: Low');
        expect(text).toContain('Starts in 13 hours');
        expect(text).toContain('Next update expected');
        expect(text).toContain('What to do');
        expect(text).toContain('Action: Clear your drains and gutters');
        expect(text).toContain('What is happening');
        expect(text).toContain('Expect 80 to 110 mm of rain');
        expect(text).toContain('Taranaki north of about Eltham, also the King Country');
        for (const word of ['Urgency', 'Future', 'Act soon', 'Certainty', 'Likely', 'More than 50%', 'Response', 'Monitor', 'Watch for updates']) {
            expect(text, word).toContain(word);
        }
        expect(text).toContain('Source: Meteorological Service of New Zealand Limited');
        expect(text).toContain('via Metservice Public CAP Alerts');
        expect(text).toContain('Creative Commons BY 4.0');
        expect(text).toContain('Signature matches the alert');
        expect(text).not.toContain('High priority');
    });

    it('puts what to do before what is happening', () => {
        const text = mountAt(metservice, MS_NOW).text();
        expect(text.indexOf('What to do')).toBeGreaterThan(-1);
        expect(text.indexOf('What to do')).toBeLessThan(text.indexOf('What is happening'));
    });

    it('draws the timeline with now between when the alert was sent and when it starts', () => {
        const wrapper = mountAt(metservice, MS_NOW);
        expect(wrapper.find('.tl').exists()).toBe(true);
        const left = (selector: string) => parseFloat((wrapper.find(selector).attributes('style') ?? '').match(/left: ([\d.]+)%/)?.[1] ?? 'NaN');
        expect(left('.tl-now')).toBeGreaterThan(0);
        expect(left('.tl-now')).toBeLessThan(left('.tl-fill'));
        expect(wrapper.find('.tl-fill').attributes('style')).toContain('background-color: rgb(255, 137, 24)');
        expect(wrapper.text()).toContain('Issued');
        expect(wrapper.text()).toContain('Ends');
    });

    it('says an alert is in effect, and then that it has expired', () => {
        expect(mountAt(metservice, Date.parse('2026-04-18T00:00:00Z')).text()).toContain('In effect · ends in 17 hours');
        expect(mountAt(metservice, Date.parse('2026-04-20T00:00:00Z')).text()).toContain('Expired 31 hours ago');
    });

    it('moves on with the clock', async () => {
        const wrapper = mountAt(metservice, MS_NOW);
        expect(wrapper.text()).toContain('Starts in 13 hours');
        await vi.advanceTimersByTimeAsync(2 * 3600 * 1000);
        expect(wrapper.text()).toContain('Starts in 11 hours');
        wrapper.unmount();
    });

    it('NEMA: high priority, the severity in its colour, the whole text folded, and the zones as chips', () => {
        const wrapper = mountAt(nema, NEMA_NOW);
        const text = wrapper.text();
        expect(text).toContain('National Emergency Management Agency');
        expect(text).toContain('TSUNAMI - National Advisory BEACH AND MARINE');
        expect(text).toContain('High priority');
        expect(text).toContain('Severe');
        expect(text).toContain('In effect · ends in 11 hours');
        expect(text).toContain('Geophysical');
        // The generic event "Alert" says nothing, so it is not shown as the kind of event
        expect(text).not.toContain('Geophysical · Alert');
        expect(text).not.toContain('What to do');
        expect(wrapper.find('.level').attributes('style')).toContain('background-color: rgb(255, 24, 30)');
        expect(text).toContain('46 areas, 46 polygons');
        expect(wrapper.findAll('.chips .chip:not(.chip-more)')).toHaveLength(10);
        expect(wrapper.find('.chip-more').text()).toBe('+ 36 more');
        expect(text).toContain('TS01: North Cape');
        expect(text).not.toContain('TS40');
    });

    it('shows the zones that were folded, and the whole text, on request, and folds them again', async () => {
        const wrapper = mountAt(nema, NEMA_NOW);
        await wrapper.find('.chip-more').trigger('click');
        expect(wrapper.findAll('.chips .chip:not(.chip-more)')).toHaveLength(46);
        expect(wrapper.find('.chip-more').text()).toBe('Show fewer');
        await wrapper.find('.chip-more').trigger('click');
        expect(wrapper.findAll('.chips .chip:not(.chip-more)')).toHaveLength(10);

        const body = wrapper.find('.body');
        expect(body.classes()).toContain('clamp');
        // The text is all there, folded by style only, and not shortened or changed
        expect(body.text()).toContain('Issued by the National Emergency Management Agency at 4:12pm 30/07/2025.');
        await wrapper.find('.more').trigger('click');
        expect(body.classes()).not.toContain('clamp');
        expect(wrapper.find('.more').text()).toBe('Show less');
    });

    it('does not fold a short text, and has no button for it', () => {
        const wrapper = mountAt(metservice, MS_NOW);
        expect(wrapper.find('.clamp').exists()).toBe(false);
        expect(wrapper.find('.more').exists()).toBe(false);
    });

    it('a publisher that gives only what CAP requires: no timeline, no instruction, no response, no language switch', () => {
        const wrapper = mountAt(minimal, OTHER_NOW);
        const text = wrapper.text();
        expect(text).toContain('Road closure: Desert Road (SH1) closed between Waiouru and Turangi');
        expect(text).toContain('Example CDEM Group');
        expect(text).toContain('Transport · Road closure');
        expect(text).toContain('In effect · no end time given');
        expect(text).toContain('No end time was given');
        expect(text).toContain('The Desert Road is closed in both directions');
        expect(text).toContain('Desert Road, between Waiouru and Turangi');
        expect(text).not.toContain('What to do');
        expect(text).not.toContain('Response');
        expect(text).not.toContain('Next update');
        expect(wrapper.find('.tl').exists()).toBe(false);
        expect(wrapper.find('.seg').exists()).toBe(false);
        expect(text).toContain('Urgency');
    });

    it('English and te reo Māori: opens on the language of the device and switches', async () => {
        const wrapper = mountAt(twoLanguages, OTHER_NOW);
        expect(wrapper.find('.seg').exists()).toBe(true);
        expect(wrapper.findAll('.seg button').map((b) => b.text())).toEqual(['English', 'Te reo Māori']);
        expect(wrapper.text()).toContain('Flooding expected in the northern valley');
        expect(wrapper.text()).toContain('Move to higher ground and take your pets.');
        expect(wrapper.text()).not.toContain('Te waipuke');
        await wrapper.findAll('.seg button')[1].trigger('click');
        expect(wrapper.text()).toContain('Te waipuke e tūmanakohia ana');
        expect(wrapper.text()).toContain('Ka piki ngā awa');
        expect(wrapper.text()).not.toContain('Flooding expected in the northern valley');
        expect(wrapper.findAll('.seg button')[1].attributes('aria-pressed')).toBe('true');
    });

    it('opens on te reo Māori when that is the language of the device', () => {
        vi.stubGlobal('navigator', { language: 'mi-NZ' });
        expect(mountAt(twoLanguages, OTHER_NOW).text()).toContain('Te waipuke e tūmanakohia ana');
    });

    it('shows each part of one language as a part of the alert', () => {
        const wrapper = mountAt(twoParts, OTHER_NOW);
        expect(wrapper.findAll('.cap-block')).toHaveLength(2);
        const text = wrapper.text();
        expect(text).toContain('Part 1 of 2');
        expect(text).toContain('Part 2 of 2');
        expect(text).toContain('Strong wind from Friday');
        expect(text).toContain('Severe gales on Saturday');
        expect(text).toContain('Wellington');
        expect(text).toContain('Wairarapa coast');
        // The flags of the alert are on the first part only
        expect(wrapper.findAll('.chip-update')).toHaveLength(1);
        expect(wrapper.find('.seg').exists()).toBe(false);
    });

    it('says what the signature means, in a quiet line, for each state', () => {
        const valid = mountAt(metservice, MS_NOW);
        expect(valid.find('.sig').text()).toBe('Signature matches the alert');
        expect(valid.find('.sig').classes()).toContain('sig-ok');
        expect(valid.text()).not.toContain('does not match');
        const expired = mountAt(metservice, MS_NOW, (f) => { element(f)._attributes.signature = 'expired'; });
        expect(expired.find('.sig').text()).toContain('its certificate was out of date when it was sent (valid until');
        expect(expired.find('.sig').classes()).toContain('sig-warn');
        // An expired certificate is a line for the foot, and nothing that is said before the alert
        expect(expired.text().indexOf('Heavy Rain Warning')).toBeLessThan(expired.text().indexOf('out of date'));
        expect(expired.find('.alert').exists()).toBe(false);
        const unchecked = mountAt(metservice, MS_NOW, (f) => { element(f)._attributes.signature = 'unverified'; });
        expect(unchecked.find('.sig').text()).toBe('The signature could not be checked');
        expect(unchecked.find('.sig').classes()).toContain('sig-quiet');
        expect(unchecked.find('.alert').exists()).toBe(false);
    });

    it('says nothing about the signature of an alert that is not signed', () => {
        for (const [f, now] of [[unsigned, MS_NOW], [nema, NEMA_NOW], [minimal, OTHER_NOW]] as const) {
            const wrapper = mountAt(f, now);
            expect(wrapper.find('.sig').exists()).toBe(false);
            expect(wrapper.text()).not.toMatch(/signature|signed/i);
        }
    });

    it('says in words, before the alert, when the signature does not match, and not in the colour of an emergency', () => {
        const wrapper = mountAt(tampered, MS_NOW);
        const text = wrapper.text();
        expect(text).toContain('This alert does not match its signature');
        expect(text).toContain('That can happen when the publisher makes a mistake, or when the alert was changed after it was issued');
        expect(text).toContain('check it with Meteorological Service of New Zealand Limited');
        expect(text.indexOf('This alert does not match its signature')).toBeLessThan(text.indexOf('Heavy Rain Warning - Orange'));
        expect(wrapper.find('.sig').text()).toBe('The signature does not match this alert');
        expect(wrapper.find('.sig').classes()).toContain('sig-bad');
        expect(wrapper.html()).not.toMatch(/\balert-danger\b|text-red/);
        // The alert is still there, as it was sent, with what it says
        expect(text).toContain('Expect 8 to 11 mm of rain');
        // An alert whose signature matches, or that has none, has no such notice
        for (const f of [metservice, watch, unsigned]) {
            expect(mountAt(f, MS_NOW).text()).not.toContain('does not match');
        }
    });

    it('MetService\'s yellow Heavy Rain Watch, as it serves it, is Minor and yellow', () => {
        const wrapper = mountAt(watch, MS_NOW);
        expect(wrapper.text()).toContain('Heavy Rain Watch');
        expect(wrapper.find('.level').text()).toBe('Minor');
        expect(wrapper.find('.level').attributes('style')).toContain('background-color: rgb(255, 235, 24)');
        expect(wrapper.text()).toContain('Possible');
    });

    it('links to the alert on the publisher\'s site, opening outside the app, and only to an https site', () => {
        const link = mountAt(metservice, MS_NOW).find('a');
        expect(link.attributes('href')).toBe('https://metservice.com/warnings/home');
        expect(link.attributes('target')).toBe('_blank');
        expect(link.attributes('rel')).toContain('noopener');
        expect(mountAt(nema, NEMA_NOW).find('a').exists()).toBe(false);
        const unsafe = mountAt(metservice, MS_NOW, (f) => { (element(f).info as { _attributes: Record<string, unknown> })._attributes.web = 'javascript:alert(1)'; });
        expect(unsafe.find('a').exists()).toBe(false);
    });

    it('shows text as text, and never as markup', () => {
        const wrapper = mountAt(metservice, MS_NOW, (f) => {
            const info = element(f).info as { headline: { _text: string }; description: { _text: string }; instruction: { _text: string } };
            info.headline._text = '<img src=x onerror=alert(1)>Warning';
            info.description._text = '<script>alert(1)</script><b>bold</b>';
            info.instruction._text = '<a href="javascript:alert(1)">act</a>';
        });
        expect(wrapper.find('img').exists()).toBe(false);
        expect(wrapper.find('script').exists()).toBe(false);
        expect(wrapper.find('.body b').exists()).toBe(false);
        expect(wrapper.find('.todo a').exists()).toBe(false);
        expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>Warning');
        expect(wrapper.text()).toContain('<script>alert(1)</script><b>bold</b>');
    });

    it('keeps the line breaks of the publisher\'s text', () => {
        const wrapper = mountAt(twoLanguages, OTHER_NOW);
        expect(wrapper.find('.body').text()).toBe('Rivers will rise over the next six hours.\nThe road to the coast may be cut.');
    });

    it('does not guess at a version it does not know', () => {
        const text = mountAt(metservice, MS_NOW, (f) => { element(f)._attributes.version = '9'; }).text();
        expect(text).toContain('Another alert version');
        expect(text).toContain('version 9');
    });

    it('says so for a marker without an alert', () => {
        expect(mount(CapTab, { props: { feature: { id: 'x', properties: {} } } }).text()).toContain('no CAP alert');
    });

    it('does not fail on an alert with nothing in it', () => {
        const wrapper = mountAt(metservice, MS_NOW, (f) => { element(f).info = [] as never; });
        expect(wrapper.text()).toContain('This alert has no text in that language.');
    });
});

describe('plugin', () => {
    function fakeApi() {
        type Tab = { key: string; match?: (f: { id: string; properties: Record<string, unknown> }) => boolean; position?: string; default?: boolean };
        const tabs = new Map<string, Tab>();
        const cotTabs = {
            add: vi.fn((tab: Tab) => { tabs.set(tab.key, tab); }),
            remove: vi.fn((key: string) => { tabs.delete(key); }),
        };
        return { api: { cotTabs } as unknown as PluginAPI, tabs, cotTabs };
    }

    it('adds a tab in front, open by default, for alerts only, and takes it away', async () => {
        const { api, tabs, cotTabs } = fakeApi();
        const instance = await plugin.install({} as never, api);
        await instance.enable();
        const tab = tabs.get('cap');
        expect(tab?.position).toBe('first');
        expect(tab?.default).toBe(true);
        expect(tab?.match?.(feature(metservice))).toBe(true);
        expect(tab?.match?.({ id: 'x', properties: {} })).toBe(false);
        await instance.disable();
        expect(cotTabs.remove).toHaveBeenCalledWith('cap');
        expect(tabs.size).toBe(0);
    });

    it('does nothing, and does not fail, on a CloudTAK without marker tabs', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const instance = await plugin.install({} as never, {} as PluginAPI);
        await expect(instance.enable()).resolves.toBeUndefined();
        await expect(instance.disable()).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});
