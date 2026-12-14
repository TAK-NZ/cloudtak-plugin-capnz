import type { App } from 'vue';
import { defineComponent, h } from 'vue';
import type { PluginAPI, PluginInstance, PluginStatic } from '@tak-ps/cloudtak';
import { IconBellRinging } from '@tabler/icons-vue';
import CapTab from './lib/CapTab.vue';
import { TAB_KEY } from './lib/constants.ts';
import { tabsOf } from './lib/host.ts';
import { hasCap } from './lib/parse.ts';
import { useHostTime } from './lib/hostTime.ts';

type TabFeature = { id: string; properties: Record<string, unknown> };

class CapPlugin implements PluginInstance {
    api: PluginAPI;

    constructor(api: PluginAPI) {
        this.api = api;
    }

    async enable(): Promise<void> {
        const tabs = tabsOf(this.api);
        if (!tabs) {
            // Only the TAK-NZ fork of CloudTAK has marker tabs. There is nothing else this plugin could do
            console.warn('CAP-NZ: this CloudTAK has no marker tabs, so the Alert tab is not offered');
            return;
        }
        // A tab on the page of every alert, in front of Details and open by default. The page is reached from the map, the radial
        // menu, a list and a link, and the tab is on all of them
        tabs.add({
            key: TAB_KEY,
            label: 'Alert',
            icon: IconBellRinging,
            position: 'first',
            default: true,
            match: (feature) => hasCap(feature.properties),
            component: defineComponent({
                props: { feature: { type: Object, required: true } },
                setup: (props) => () => h(CapTab, { feature: props.feature as TabFeature }),
            }),
        });
    }

    async disable(): Promise<void> {
        tabsOf(this.api)?.remove(TAB_KEY);
    }
}

const plugin: PluginStatic = {
    async install(_app: App, api: PluginAPI): Promise<PluginInstance> {
        useHostTime(api);
        return new CapPlugin(api);
    },
};

export default plugin;
