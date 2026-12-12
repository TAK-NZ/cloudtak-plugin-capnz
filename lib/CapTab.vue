<template>
    <div class='cap-tab px-2 py-2'>
        <div
            v-if='!result'
            class='text-center text-secondary py-4'
        >
            This marker has no CAP alert.
        </div>
        <TablerInlineAlert
            v-else-if='isUnsupported(result)'
            severity='warning'
            title='Another alert version'
            :description='`This marker uses alert version ${result.unsupportedVersion}. This plugin reads version ${SUPPORTED_VERSION}.`'
        />
        <template v-else>
            <!-- A signature that does not match is the one thing that is said before anything else -->
            <TablerInlineAlert
                v-if='alert.signature === "invalid"'
                severity='danger'
                title='The signature does not match this alert'
                :description='`It may have been changed after ${issuer} issued it. Check it with ${issuer} before you rely on it.`'
            />

            <div class='d-flex align-items-center gap-2 mb-2 small text-secondary'>
                <span
                    class='dot'
                    :style='`background-color: ${firstColour}`'
                />
                <span v-text='issuer' />
                <IconShieldCheck
                    v-if='alert.signature === "verified"'
                    :size='16'
                    class='text-green'
                    title='Signature verified'
                />
            </div>

            <div
                v-if='languages.length > 1'
                class='seg mb-2'
                role='group'
                aria-label='Language'
            >
                <button
                    v-for='language in languages'
                    :key='language ?? ""'
                    type='button'
                    :class='{ on: language === selected }'
                    :aria-pressed='language === selected'
                    @click='chosen = language'
                    v-text='languageName(language)'
                />
            </div>

            <CapInfoBlock
                v-for='(info, i) in blocks'
                :key='i'
                :alert='alert'
                :info='info'
                :index='i'
                :count='blocks.length'
                :now='now'
            />

            <div
                v-if='!blocks.length'
                class='text-secondary py-3'
            >
                This alert has no text in that language.
            </div>

            <!-- Who, under what licence, and whether the alert is as it was issued -->
            <div class='foot small text-secondary'>
                <div>
                    <div>Source: {{ issuer }}</div>
                    <div v-if='alert.channel'>
                        via {{ alert.channel }}
                    </div>
                    <div v-if='alert.rights'>
                        {{ alert.rights }}
                    </div>
                    <div
                        class='sig'
                        :class='`sig-${note.tone}`'
                    >
                        <component
                            :is='noteIcon'
                            :size='14'
                        />
                        {{ note.text }}
                    </div>
                </div>
                <a
                    v-if='web'
                    :href='web'
                    target='_blank'
                    rel='noopener noreferrer'
                    class='d-inline-flex align-items-start gap-1 text-nowrap'
                >
                    The alert on the publisher's site
                    <IconExternalLink :size='14' />
                </a>
            </div>
        </template>
    </div>
</template>

<script setup lang='ts'>
import { computed, onBeforeUnmount, ref } from 'vue';
import { TablerInlineAlert } from '@tak-ps/vue-tabler';
import { IconExternalLink, IconShield, IconShieldCheck, IconShieldOff, IconShieldX } from '@tabler/icons-vue';
import CapInfoBlock from './CapInfoBlock.vue';
import { SUPPORTED_VERSION } from './constants.ts';
import { defaultLanguage, languageName, signatureNote } from './labels.ts';
import { isUnsupported, parseCap } from './parse.ts';
import type { Alert } from './parse.ts';
import { infosOf, languagesOf } from './state.ts';

const props = defineProps<{
    /** The marker the page shows, as the host hands it to a tab */
    feature: { id: string; properties: Record<string, unknown> };
}>();

// "Starts in 39 minutes" and the timeline follow the clock, so a tab that is open for an hour stays right
const now = ref(Date.now());
const timer = setInterval(() => { now.value = Date.now(); }, 30 * 1000);
onBeforeUnmount(() => clearInterval(timer));

const result = computed(() => parseCap(props.feature.properties));

// The template reaches `alert` only where `result` is an alert. An empty one keeps the types and the checks simple
const EMPTY: Alert = { identifier: '', sender: '', msgType: '', status: '', highPriority: false, signature: 'none', references: [], infos: [] };
const alert = computed<Alert>(() => {
    const current = result.value;
    return current && !isUnsupported(current) ? current.alert : EMPTY;
});

const languages = computed(() => languagesOf(alert.value));
// The language the reader picked, until the alert has none of that language, which is when it changed under them
const chosen = ref<string | undefined>();
const selected = computed(() => {
    const picked = chosen.value;
    if (picked !== undefined && languages.value.includes(picked)) return picked;
    return defaultLanguage(alert.value.infos, typeof navigator === 'undefined' ? undefined : navigator.language);
});
const blocks = computed(() => infosOf(alert.value, selected.value));

const firstInfo = computed(() => blocks.value[0] ?? alert.value.infos[0]);
const issuer = computed(() => firstInfo.value?.senderName ?? alert.value.sender);
const firstColour = computed(() => firstInfo.value?.colour ?? '#8d949c');
const web = computed(() => blocks.value.map((b) => b.web).find(Boolean));

const note = computed(() => signatureNote(alert.value));
const noteIcon = computed(() => ({ good: IconShieldCheck, quiet: IconShield, warn: IconShieldOff, bad: IconShieldX })[note.value.tone]);
</script>

<style scoped>
.dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
}
.seg {
    display: inline-flex;
    overflow: hidden;
    border: 1px solid var(--tblr-border-color, #33465e);
    border-radius: 7px;
}
.seg button {
    padding: 5px 12px;
    border: 0;
    background: transparent;
    color: var(--tblr-secondary, #9aa7b8);
    font-size: 12.5px;
}
.seg button.on {
    background: rgba(66, 153, 225, 0.3);
    color: var(--tblr-body-color, #fff);
    font-weight: 600;
}
.foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px 14px;
    margin-top: 1.1rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--tblr-border-color, #2b3a4e);
    line-height: 1.4;
}
.sig {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-top: 4px;
}
.sig-good {
    color: var(--tblr-green, #2fb344);
}
.sig-warn {
    color: var(--tblr-yellow, #f59f00);
}
.sig-bad {
    color: var(--tblr-red, #d63939);
    font-weight: 600;
}
/* On a touch screen a button is at least as high as Apple and Google ask a target to be */
@media (pointer: coarse) {
    .seg button {
        min-height: 44px;
        padding-left: 1rem;
        padding-right: 1rem;
    }
    .cap-tab .small,
    .cap-tab small {
        font-size: 14px;
    }
}
</style>
