<template>
    <div class='cap-block'>
        <div
            v-if='count > 1'
            class='small text-secondary mb-1'
        >
            Part {{ index + 1 }} of {{ count }}
        </div>

        <!-- What it is, and how serious -->
        <div
            class='head'
            :style='`border-color: ${colour}`'
        >
            <div class='d-flex align-items-start gap-2'>
                <component
                    :is='icon'
                    :size='26'
                    stroke='1.6'
                    class='flex-shrink-0'
                />
                <div class='flex-grow-1 min-w-0'>
                    <div
                        class='h-title'
                        v-text='info.headline ?? info.event ?? "Alert"'
                    />
                    <div
                        v-if='kind'
                        class='small text-secondary'
                        v-text='kind'
                    />
                </div>
            </div>
            <div class='d-flex flex-wrap gap-2 align-items-center mt-2'>
                <span
                    v-if='info.severity'
                    class='level'
                    :style='`background-color: ${colour}; color: ${textOn(colour)}`'
                    v-text='info.severity'
                />
                <span
                    v-if='index === 0 && alert.highPriority'
                    class='chip chip-priority'
                    title='CAP-NZ: urgency Immediate or Expected, severity Extreme or Severe, certainty Observed or Likely'
                >
                    High priority
                </span>
                <span
                    v-if='index === 0 && changes'
                    class='chip chip-update'
                    v-text='changes'
                />
                <span
                    v-if='info.chanceOfUpgrade'
                    class='chip chip-warn'
                >
                    Chance of upgrade: {{ info.chanceOfUpgrade }}
                </span>
            </div>
        </div>

        <!-- When -->
        <div
            v-if='timing'
            class='phase'
            :class='`phase-${timing.phase}`'
            v-text='timing.text'
        />
        <div
            v-if='timeline'
            class='tl'
        >
            <div class='tl-bar'>
                <i
                    class='tl-fill'
                    :style='`left: ${timeline.start * 100}%; width: ${(timeline.end - timeline.start) * 100}%; background-color: ${colour}`'
                />
                <b
                    class='tl-now'
                    :style='`left: ${timeline.now * 100}%`'
                ><u>Now</u></b>
            </div>
            <div class='tl-labels'>
                <span><em>Issued</em>{{ alert.sent !== undefined ? formatWhen(alert.sent) : '' }}</span>
                <span class='mid'><em>Starts</em>{{ formatWhen(timeline.from + timeline.start * (timeline.to - timeline.from)) }}</span>
                <span class='end'><em>Ends</em>{{ formatWhen(timeline.to) }}</span>
            </div>
        </div>
        <div
            v-else-if='timing'
            class='small text-secondary mb-2'
        >
            No end time was given, so the alert stays on the map until it is replaced or the feed drops it.
        </div>
        <div
            v-if='info.nextUpdate !== undefined'
            class='small text-secondary mb-2'
        >
            Next update expected <b class='text-body'>{{ formatWhen(info.nextUpdate) }}</b>. The publisher does not promise it.
        </div>

        <!-- What to do comes before what is happening: the standard keeps the two apart, and the first is what the reader needs -->
        <div
            v-if='info.instruction'
            class='section'
        >
            <div class='section-title'>
                What to do
            </div>
            <div
                class='todo text-pre'
                v-text='info.instruction'
            />
        </div>
        <div
            v-if='info.description'
            class='section'
        >
            <div class='section-title'>
                What is happening
            </div>
            <div
                class='text-pre body'
                :class='{ clamp: folded }'
                v-text='info.description'
            />
            <button
                v-if='long'
                type='button'
                class='btn btn-link p-0 more'
                @click='expanded = !expanded'
            >
                {{ expanded ? 'Show less' : 'Show the whole message' }}
            </button>
        </div>

        <!-- Where -->
        <div
            v-if='areas.names.length'
            class='section'
        >
            <div class='section-title'>
                Where
            </div>
            <div
                v-if='areaSummary'
                class='small text-secondary mb-1'
                v-text='areaSummary'
            />
            <div
                v-if='areas.names.length === 1'
                v-text='areas.names[0]'
            />
            <div
                v-else
                class='chips'
            >
                <span
                    v-for='name in shownAreas'
                    :key='name'
                    class='chip'
                    v-text='name'
                />
                <button
                    v-if='areas.names.length > AREAS_SHOWN'
                    type='button'
                    class='chip chip-more'
                    @click='allAreas = !allAreas'
                >
                    {{ allAreas ? 'Show fewer' : `+ ${areas.names.length - AREAS_SHOWN} more` }}
                </button>
            </div>
        </div>

        <!-- How serious -->
        <div
            v-if='matrix.length'
            class='section'
        >
            <div class='section-title'>
                How serious
            </div>
            <div class='matrix'>
                <div
                    v-for='cell in matrix'
                    :key='cell.label'
                    class='m'
                >
                    <em v-text='cell.label' />
                    <b v-text='cell.value' />
                    <div
                        v-if='cell.hint'
                        class='hint'
                        v-text='cell.hint'
                    />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { Component } from 'vue';
import { IconAlertTriangle, IconBuildingBroadcastTower, IconCar, IconCloudStorm, IconFlame, IconHeartbeat, IconLeaf, IconLifebuoy, IconMountain, IconShield } from '@tabler/icons-vue';
import { formatWhen } from './format.ts';
import { categoryName, hint } from './labels.ts';
import type { Alert, Info } from './parse.ts';
import { areasOf, timelineOf, timingOf } from './state.ts';

/** More than this many characters of text is folded to a few lines. The whole of it is one tap away, and none of it is changed */
const LONG_TEXT = 500;
const AREAS_SHOWN = 10;
/** The colour of an alert that gives none, and none can be worked out from its severity */
const NO_COLOUR = '#8d949c';

const ICONS: Record<string, Component> = {
    Met: IconCloudStorm,
    Geo: IconMountain,
    Fire: IconFlame,
    Health: IconHeartbeat,
    Transport: IconCar,
    Infra: IconBuildingBroadcastTower,
    Env: IconLeaf,
    Rescue: IconLifebuoy,
    Security: IconShield,
};

const props = defineProps<{
    alert: Alert;
    info: Info;
    /** Which of the blocks of this language this is, and how many there are */
    index: number;
    count: number;
    /** The time now, in milliseconds */
    now: number;
}>();

const expanded = ref(false);
const allAreas = ref(false);

const colour = computed(() => props.info.colour ?? NO_COLOUR);
const icon = computed(() => ICONS[props.info.categories[0] ?? ''] ?? IconAlertTriangle);

/** `Meteorological · Rain`. An event of `Alert` says nothing, and some publishers give no other */
const kind = computed(() => {
    const parts = props.info.categories.map(categoryName);
    const event = props.info.event;
    if (event && event.toLowerCase() !== 'alert' && !parts.includes(event)) parts.push(event);
    return parts.join(' · ');
});

/** Whether this is a new alert or replaces one, and when the one it replaces was sent */
const changes = computed(() => {
    const { alert } = props;
    if (alert.msgType === 'Update') {
        const sent = alert.references.find((r) => r.sent !== undefined)?.sent;
        return sent !== undefined ? `Update · replaces the alert sent ${formatWhen(sent)}` : 'Update';
    }
    return alert.msgType === 'Alert' ? 'New alert' : '';
});

const timing = computed(() => timingOf(props.alert, props.info, props.now));
const timeline = computed(() => timelineOf(props.alert, props.info, props.now));

const long = computed(() => (props.info.description?.length ?? 0) > LONG_TEXT);
const folded = computed(() => long.value && !expanded.value);

const areas = computed(() => areasOf(props.info));
const shownAreas = computed(() => allAreas.value ? areas.value.names : areas.value.names.slice(0, AREAS_SHOWN));
const areaSummary = computed(() => {
    const { names, polygons } = areas.value;
    const parts: string[] = [];
    if (names.length > 1) parts.push(`${names.length} areas`);
    // One polygon is the shape of one area, and says nothing to a reader that the name does not
    if (polygons > 1) parts.push(`${polygons} polygons`);
    return parts.join(', ');
});

const matrix = computed(() => {
    const { urgency, severity, certainty, responseTypes } = props.info;
    const response = responseTypes.join(', ');
    return [
        { label: 'Urgency', value: urgency, hint: hint('urgency', urgency) },
        { label: 'Severity', value: severity, hint: hint('severity', severity) },
        { label: 'Certainty', value: certainty, hint: hint('certainty', certainty) },
        { label: 'Response', value: response || undefined, hint: hint('response', responseTypes[0]) },
    ].filter((cell): cell is { label: string; value: string; hint: string | undefined } => !!cell.value);
});

/** Dark text on a light colour and white on a dark one */
function textOn(hex: string): string {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? '#111111' : '#ffffff';
}
</script>

<style scoped>
.min-w-0 {
    min-width: 0;
}
.text-pre {
    white-space: pre-line;
}
.head {
    padding: 0.6rem 0.75rem;
    border-left: 5px solid;
    border-radius: 8px;
    background: var(--tblr-bg-surface-secondary, rgba(255, 255, 255, 0.04));
}
.h-title {
    font-size: 1.05rem;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: anywhere;
}
.level {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 4px;
    font-size: 13px;
    font-weight: 700;
}
.chip {
    display: inline-block;
    padding: 2px 8px;
    border: 0;
    border-radius: 10px;
    background: rgba(128, 140, 160, 0.22);
    color: inherit;
    font-size: 11.5px;
    line-height: 1.5;
}
.chip-priority {
    background: #7a1d1d;
    color: #ffdada;
    font-weight: 700;
}
.chip-update {
    background: rgba(66, 153, 225, 0.25);
}
.chip-warn {
    background: rgba(244, 207, 133, 0.22);
}
.chip-more {
    background: transparent;
    border: 1px dashed rgba(128, 140, 160, 0.6);
    cursor: pointer;
}
.chips {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
}
.phase {
    margin: 0.7rem 0 0.4rem;
    padding: 6px 10px;
    border-radius: 6px;
    background: rgba(128, 140, 160, 0.2);
    font-size: 14px;
    font-weight: 600;
}
.phase-active {
    background: rgba(239, 43, 47, 0.18);
}
.phase-expired {
    background: rgba(128, 140, 160, 0.14);
    color: var(--tblr-secondary, #9aa7b8);
}
.tl {
    margin: 22px 0 10px;
}
.tl-bar {
    position: relative;
    height: 10px;
    border-radius: 5px;
    background: rgba(128, 140, 160, 0.3);
}
.tl-fill {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: 5px;
    opacity: 0.85;
}
.tl-now {
    position: absolute;
    top: -5px;
    width: 2px;
    height: 20px;
    background: currentColor;
}
.tl-now u {
    position: absolute;
    top: -15px;
    left: -12px;
    font-size: 10px;
    text-decoration: none;
}
.tl-labels {
    display: flex;
    justify-content: space-between;
    margin-top: 7px;
    font-size: 11.5px;
    line-height: 1.3;
}
.tl-labels em {
    display: block;
    font-size: 10px;
    font-style: normal;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--tblr-secondary, #8c9bb0);
}
.tl-labels .mid {
    text-align: center;
}
.tl-labels .end {
    text-align: right;
}
.section {
    margin-top: 0.9rem;
}
.section-title {
    margin-bottom: 0.4rem;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--tblr-secondary, #8c9bb0);
}
.body {
    font-size: 13.5px;
    line-height: 1.5;
}
.clamp {
    display: -webkit-box;
    -webkit-line-clamp: 7;
    -webkit-box-orient: vertical;
    overflow: hidden;
}
.more {
    margin-top: 6px;
    font-size: 12.5px;
    font-weight: 600;
}
.todo {
    padding: 0.55rem 0.75rem;
    border-left: 4px solid var(--tblr-blue, #4299e1);
    border-radius: 6px;
    background: rgba(66, 153, 225, 0.12);
    font-size: 13.5px;
    font-weight: 600;
}
.matrix {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(80px, 1fr));
    gap: 6px;
}
.m {
    padding: 7px 8px;
    border-radius: 6px;
    background: var(--tblr-bg-surface-secondary, rgba(255, 255, 255, 0.04));
}
.m em {
    display: block;
    font-size: 10px;
    font-style: normal;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--tblr-secondary, #8c9bb0);
}
.m b {
    display: block;
    font-size: 13px;
}
.m .hint {
    margin-top: 1px;
    font-size: 10.5px;
    color: var(--tblr-secondary, #9aa7b8);
}
/* On a touch screen a button is at least as high as Apple and Google ask a target to be */
@media (pointer: coarse) {
    .more,
    .chip-more {
        min-height: 44px;
    }
    .cap-block .small,
    .cap-block small {
        font-size: 14px;
    }
}
</style>
