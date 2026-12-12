/** `Fri 11 Dec, 18:16`, in the time zone of the viewer unless one is given */
export function formatWhen(ms: number, timeZone?: string): string {
    const parts = new Intl.DateTimeFormat(undefined, {
        timeZone,
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(new Date(ms));
    const part = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
    return `${part('weekday')} ${part('day')} ${part('month')}, ${part('hour')}:${part('minute')}`;
}

function unit(value: number, name: string): string {
    return `${value} ${name}${value === 1 ? '' : 's'}`;
}

/** `22 hours`, `39 minutes` or `2 days`: how long, floored, so a time does not jump to the next unit a few seconds before it gets there */
export function duration(ms: number): string {
    const minutes = Math.floor(Math.abs(ms) / 60000);
    if (minutes < 1) return 'less than a minute';
    if (minutes < 60) return unit(minutes, 'minute');
    if (minutes < 48 * 60) return unit(Math.floor(minutes / 60), 'hour');
    return unit(Math.floor(minutes / (24 * 60)), 'day');
}

/** `22 hours ago`, or `in 1 day` */
export function relative(target: number, now: number): string {
    const diff = target - now;
    if (Math.abs(diff) < 60000) return 'just now';
    return diff < 0 ? `${duration(diff)} ago` : `in ${duration(diff)}`;
}

/** `20 Oct 2026`, in the time zone of the viewer unless one is given */
export function formatDate(ms: number, timeZone?: string): string {
    return new Intl.DateTimeFormat(undefined, { timeZone, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms));
}
