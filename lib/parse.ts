import { ELEMENT, SUPPORTED_VERSION } from './constants.ts';

/**
 * What etl-capnz found when it checked the signature of the alert. It has the alert as it arrived, which a browser does not.
 *
 * - none: the alert is not signed
 * - valid: the signature matches the alert, and the certificate was in date when the alert was sent
 * - expired: the signature matches the alert, but the certificate was out of date when the alert was sent
 * - unverified: it could not be checked. Nothing says the alert was changed
 * - invalid: it does not match. The alert was changed after it was signed, the signature is another alert's, or the publisher made a mistake
 *
 * A match says the alert is as it was signed, and not who signed it: nothing is trusted by key, since the publishers' certificates are self-signed.
 */
export type SignatureState = 'none' | 'valid' | 'expired' | 'unverified' | 'invalid';

const SIGNATURE_STATES: readonly string[] = ['none', 'valid', 'expired', 'unverified', 'invalid'];

export interface Area {
    /** As the publisher wrote it. For NEMA a list of zones separated by `;` */
    description?: string;
    polygons: number;
    circles: number;
}

/** One `<info>` block of the alert: one language, or one part of an event */
export interface Info {
    language?: string;
    categories: string[];
    event?: string;
    eventCodes: string[];
    urgency?: string;
    severity?: string;
    certainty?: string;
    responseTypes: string[];
    /** Milliseconds since the epoch */
    effective?: number;
    onset?: number;
    expires?: number;
    senderName?: string;
    /** A link to the alert on the publisher's site. Only an https one */
    web?: string;
    /** `#RRGGBB`, the publisher's or the one of the severity */
    colour?: string;
    colourName?: string;
    nextUpdate?: number;
    chanceOfUpgrade?: string;
    headline?: string;
    description?: string;
    instruction?: string;
    areas: Area[];
}

export interface Reference {
    identifier: string;
    sent?: number;
}

export interface Alert {
    identifier: string;
    sender: string;
    msgType: string;
    status: string;
    /** Milliseconds since the epoch */
    sent?: number;
    /** Urgent, severe and certain, as the CAP-NZ technical standard says */
    highPriority: boolean;
    signature: SignatureState;
    /** When the certificate of the signature expires, in milliseconds */
    certificateExpires?: number;
    /** The title of the feed the alert came from, and what the publisher says about the rights to it */
    channel?: string;
    rights?: string;
    references: Reference[];
    infos: Info[];
}

export type AlertResult = { alert: Alert } | { unsupportedVersion: string };

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The attribute of an element in the shape the API carries a detail element in: `{ _attributes: { name: value } }` */
function attribute(element: unknown, name: string): unknown {
    if (!isNode(element) || !isNode(element._attributes)) return undefined;
    return element._attributes[name];
}

/** XML has no numbers, so a value read back from a CoT is a string. A missing or malformed one is undefined, never NaN */
function number(value: unknown): number | undefined {
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
    if (typeof value !== 'string' || value.trim() === '') return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function text(value: unknown): string | undefined {
    if (typeof value === 'string') return value.length ? value : undefined;
    if (typeof value === 'number') return String(value);
    return undefined;
}

function bool(value: unknown): boolean | undefined {
    if (typeof value === 'boolean') return value;
    if (value === 'true') return true;
    if (value === 'false') return false;
    return undefined;
}

function time(value: unknown): number | undefined {
    const raw = text(value);
    if (!raw) return undefined;
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
}

/** The text of an element, as the API carries it: `{ _text: '...' }` */
function content(element: unknown): string | undefined {
    return isNode(element) ? text(element._text) : undefined;
}

/** A detail element that repeats is a list when there are several and a single object when there is one */
function list(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return value === undefined ? [] : [value];
}

function csv(value: unknown): string[] {
    return (text(value) ?? '').split(',').map((v) => v.trim()).filter(Boolean);
}

/** A colour is used as a style, so only a hex colour is accepted, whatever a CoT says */
function colour(value: unknown): string | undefined {
    const raw = text(value);
    return raw && /^#[0-9a-f]{6}$/i.test(raw) ? raw : undefined;
}

/** A link to the publisher's page. A CoT is data from outside, so only an https link is offered */
function link(value: unknown): string | undefined {
    const raw = text(value);
    if (!raw) return undefined;
    try {
        return new URL(raw).protocol === 'https:' ? raw : undefined;
    } catch {
        return undefined;
    }
}

/** Whether a marker is an alert this plugin can show a tab for. Cheap, as it runs for every marker that is opened */
export function hasCap(properties: Record<string, unknown>): boolean {
    const extensions = properties.extensions;
    return isNode(extensions) && isNode(extensions[ELEMENT]);
}

function readInfo(raw: Node): Info {
    return {
        language: text(attribute(raw, 'language')),
        categories: csv(attribute(raw, 'category')),
        event: text(attribute(raw, 'event')),
        eventCodes: csv(attribute(raw, 'eventCode')),
        urgency: text(attribute(raw, 'urgency')),
        severity: text(attribute(raw, 'severity')),
        certainty: text(attribute(raw, 'certainty')),
        responseTypes: csv(attribute(raw, 'responseType')),
        effective: time(attribute(raw, 'effective')),
        onset: time(attribute(raw, 'onset')),
        expires: time(attribute(raw, 'expires')),
        senderName: text(attribute(raw, 'senderName')),
        web: link(attribute(raw, 'web')),
        colour: colour(attribute(raw, 'colour')),
        colourName: text(attribute(raw, 'colourName')),
        nextUpdate: time(attribute(raw, 'nextUpdate')),
        chanceOfUpgrade: text(attribute(raw, 'chanceOfUpgrade')),
        headline: content(raw.headline),
        description: content(raw.description),
        instruction: content(raw.instruction),
        areas: list(raw.area).filter(isNode).map((area) => ({
            description: text(attribute(area, 'description')),
            polygons: number(attribute(area, 'polygons')) ?? 0,
            circles: number(attribute(area, 'circles')) ?? 0,
        })),
    };
}

/**
 * Read the alert from the marker's properties
 *
 * Returns undefined for a marker that is not an alert. A part that is missing is left out, so one malformed part does not hide the others.
 */
export function parseCap(properties: Record<string, unknown>): AlertResult | undefined {
    if (!hasCap(properties)) return undefined;
    const element = (properties.extensions as Node)[ELEMENT] as Node;
    const version = text(attribute(element, 'version')) ?? '';
    if (version !== SUPPORTED_VERSION) return { unsupportedVersion: version || 'unknown' };

    const signature = text(attribute(element, 'signature')) ?? 'none';
    return {
        alert: {
            identifier: text(attribute(element, 'identifier')) ?? '',
            sender: text(attribute(element, 'sender')) ?? '',
            msgType: text(attribute(element, 'msgType')) ?? '',
            status: text(attribute(element, 'status')) ?? '',
            sent: time(attribute(element, 'sent')),
            highPriority: bool(attribute(element, 'highPriority')) ?? false,
            // A state that is not one of those is a state this plugin does not know, which is as good as not checked
            signature: (SIGNATURE_STATES.includes(signature) ? signature : 'unverified') as SignatureState,
            certificateExpires: time(attribute(element, 'certificateExpires')),
            channel: text(attribute(element, 'channel')),
            rights: text(attribute(element, 'rights')),
            references: list(element.reference).filter(isNode).map((r) => ({
                identifier: text(attribute(r, 'identifier')) ?? '',
                sent: time(attribute(r, 'sent')),
            })).filter((r) => r.identifier),
            infos: list(element.info).filter(isNode).map(readInfo),
        },
    };
}

export function isUnsupported(result: AlertResult): result is { unsupportedVersion: string } {
    return 'unsupportedVersion' in result;
}
