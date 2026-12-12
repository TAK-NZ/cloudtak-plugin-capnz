import type { Alert, Info, SignatureState } from './parse.ts';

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

/** The signature, in a line for the foot of the tab. `tone` says how much attention it needs */
export function signatureNote(alert: Alert): { text: string; tone: 'good' | 'quiet' | 'warn' | 'bad' } {
    const states: Record<SignatureState, { text: string; tone: 'good' | 'quiet' | 'warn' | 'bad' }> = {
        verified: { text: `Verified${alert.signer ? `, signed by ${alert.signer}` : ''}`, tone: 'good' },
        untrusted: { text: 'Signed, and the alert matches its signature. The signer is not confirmed', tone: 'quiet' },
        expired: { text: `Signed, but the certificate${alert.signer ? ` of ${alert.signer}` : ''} has expired`, tone: 'warn' },
        unverified: { text: 'Signed, but the signature could not be checked', tone: 'quiet' },
        invalid: { text: 'The signature does not match this alert', tone: 'bad' },
        none: { text: 'Not signed', tone: 'quiet' },
    };
    return states[alert.signature];
}
