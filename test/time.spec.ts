import { afterEach, describe, expect, it } from 'vitest';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { formatDate, formatWhen } from '../lib/format.ts';
import { useHostTime } from '../lib/hostTime.ts';

const SENT = Date.parse('2026-12-13T20:04:33.000Z');
const app = (answers: Record<string, string>) => ({ time: { format: (_input: unknown, format = 'full') => answers[format] ?? '' } }) as unknown as PluginAPI;

describe('the times of the alert', () => {
    afterEach(() => useHostTime({} as PluginAPI));

    it('are the ones of the app, with the zone, when the app has a formatter', () => {
        useHostTime(app({ full: '2026-12-14 09:04 NZDT', date: '2026-12-14' }));
        expect(formatWhen(SENT)).toBe('2026-12-14 09:04 NZDT');
        expect(formatDate(SENT)).toBe('2026-12-14');
    });

    it('keep the time zone that is asked for, whatever the app says', () => {
        useHostTime(app({ full: 'from the app', date: 'from the app' }));
        expect(formatWhen(SENT, 'Pacific/Auckland')).toBe('Mon 14 Dec, 09:04');
        expect(formatWhen(SENT, 'UTC')).toBe('Sun 13 Dec, 20:04');
        expect(formatDate(SENT, 'UTC')).not.toBe('from the app');
    });

    it('are the viewer\'s own when the app has no formatter, as in an older CloudTAK', () => {
        useHostTime({} as PluginAPI);
        expect(formatWhen(SENT)).toMatch(/^\w{3} \d{1,2} \w{3}, \d\d:\d\d$/);
    });
});
