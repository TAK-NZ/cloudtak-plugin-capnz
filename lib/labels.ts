import { formatDate } from './format.ts';
import type { Alert, Info } from './parse.ts';

/** The CAP categories, in words */
const CATEGORIES: Record<string, string> = {
    Geo: 'Geophysical',
    Met: 'Meteorological',
    Safety: 'Public safety',
    Security: 'Security',
    Rescue: 'Rescue and recovery',
    Fire: 'Fire',
    Health: 'Health',
    Env: 'Environmental',
    Transport: 'Transport',
    Infra: 'Infrastructure',
    CBRNE: 'Chemical, biological, radiological, nuclear or explosive',
    Other: 'Other',
};

export function categoryName(category: string): string {
    return CATEGORIES[category] ?? category;
}

/**
 * What a value of urgency, severity, certainty and response type means, as the CAP standard and the CAP-NZ technical standard word it
 * The values are the publisher's, so one that is not here has no hint and is shown as it is
 */
const HINTS: Record<'urgency' | 'severity' | 'certainty' | 'response', Record<string, string>> = {
    urgency: {
        Immediate: 'Act now',
        Expected: 'Act within the hour',
        Future: 'Act soon',
        Past: 'No longer needed',
    },
    severity: {
        Extreme: 'Extraordinary threat',
        Severe: 'Significant threat',
        Moderate: 'Possible threat',
        Minor: 'Little or no threat',
    },
    certainty: {
        Observed: 'Happening',
        Likely: 'More than 50%',
        Possible: 'Up to 50%',
        Unlikely: 'Not expected',
    },
    response: {
        Shelter: 'Take shelter',
        Evacuate: 'Leave the area',
        Prepare: 'Get ready',
        Execute: 'Do what it says',
        Avoid: 'Keep away',
        Monitor: 'Watch for updates',
        Assess: 'Assess the situation',
        AllClear: 'All clear',
        None: 'No action',
    },
};

export function hint(kind: 'urgency' | 'severity' | 'certainty' | 'response', value: string | undefined): string | undefined {
    return value ? HINTS[kind][value] : undefined;
}

/** `en-NZ` as `English`, `mi` as `Te reo Māori`, and a code that is not known as itself */
export function languageName(language: string | undefined): string {
    if (!language) return 'Alert';
    const base = language.split('-')[0].toLowerCase();
    if (base === 'mi') return 'Te reo Māori';
    try {
        const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(base);
        return name && name !== base ? name : language;
    } catch {
        return language;
    }
}

/** The language of the info blocks the tab opens on: the device's, else English, else the first */
export function defaultLanguage(infos: readonly Info[], device: string | undefined): string | undefined {
    const languages = [...new Set(infos.map((i) => i.language))];
    const base = (l: string | undefined) => (l ?? '').split('-')[0].toLowerCase();
    const wanted = base(device);
    return languages.find((l) => wanted && base(l) === wanted)
        ?? languages.find((l) => base(l) === 'en')
        ?? languages[0];
}

/** How much attention a line about the signature needs */
export type Tone = 'ok' | 'quiet' | 'warn' | 'bad';

/**
 * The signature, in a line for the foot of the tab. An alert that is not signed has none: most publishers do not sign, and the line would
 * say nothing about the alert. A signature that does not match is the one that is said first, and that is for the tab to do
 */
export function signatureNote(alert: Alert): { text: string; tone: Tone } | undefined {
    switch (alert.signature) {
        case 'valid': return { text: 'Signature matches the alert', tone: 'ok' };
        case 'expired': {
            const until = alert.certificateExpires !== undefined ? ` (valid until ${formatDate(alert.certificateExpires)})` : '';
            return { text: `Signature matches the alert, but its certificate was out of date when it was sent${until}`, tone: 'warn' };
        }
        case 'unverified': return { text: 'The signature could not be checked', tone: 'quiet' };
        case 'invalid': return { text: 'The signature does not match this alert', tone: 'bad' };
        default: return undefined;
    }
}
