# CAP-NZ

CloudTAK plugin that adds an **Alert** tab to the page of a [CAP-NZ](https://www.civildefence.govt.nz/guidance-training/guidelines/technical-standards/common-alerting-protocol) alert: a MetService weather warning, an Emergency Mobile Alert from NEMA or a CDEM Group, an earthquake notification from GeoNet, or the alert of any other publisher of Common Alerting Protocol messages. The tab says who issued it, how serious it is, when it applies, what to do, what is happening, where, and whether the alert is as it was issued.

The markers come from [etl-capnz](https://github.com/TAK-NZ/etl-capnz). The plugin reads the alert from a structured detail element that the ETL adds, so it does not parse the marker's remarks.

## One tab for every publisher

Publishers fill CAP differently. MetService gives an onset, a colour, a next update and an instruction. A NEMA Emergency Mobile Alert gives an effective time, a generic event, one long text, no instruction and a list of zones. A CDEM Group may give an English and a te reo Māori version, or several parts. So the tab shows what CAP itself defines, the same way for every publisher, and shows each part only when the alert has it. Nothing in it is specific to one publisher, and a publisher the plugin has never seen gets the same tab.

## What it does

* An **Alert** tab on the page of every alert, in front of Details and open by default. The page is reached from the map, the radial menu, a list or a link, and the tab is on all of them. A marker without the alert element has no tab.
* **Header**: who issued it, its headline, what kind of event it is, and how serious (the severity, in the alert's colour). A **High priority** flag appears when the alert meets the CAP-NZ definition: urgency Immediate or Expected, severity Extreme or Severe, and certainty Observed or Likely. A chip says whether it is a new alert or an update, and when the alert it replaces was sent. A publisher's chance of upgrade (MetService gives one) is shown.
* **When**: whether the alert is yet to start, in effect or has expired, with how long to go. A timeline runs from when the alert was sent to when it ends, with now marked, and says when it starts. When the publisher gives a next update time, it is shown. An alert with no end says so.
* **What to do** comes before **What is happening**, because the CAP-NZ technical standard keeps the instruction apart from the description, and the instruction is what a reader needs first. An alert with no instruction has no such section.
* **Where**: the names of the areas. A list of zones, such as NEMA's, is shown as chips, the first ten with the rest one tap away.
* **How serious**: urgency, severity, certainty and the recommended response, each with what it means in a few words.
* **Languages**: an alert with more than one language (the technical standard recommends English and te reo Māori) has a switch. The tab opens on the language of the device, else English. An alert that has several parts in one language shows each as a part.
* **Long texts** are folded to a few lines with the whole message one tap away. Nothing is shortened or changed. MetService's Code of Practice asks for its alerts to be passed on without modification, so the plugin shows the text as it was written and says where it came from.
* **Source and signature**: the issuer, the feed the alert came from, the licence the publisher states for it, a link to the alert on the publisher's site (an https link only), and a line about the alert's digital signature when it has one.

### The signature

MetService signs its alerts, and the CAP-NZ technical standard says an alert should be signed by its originator. The ETL checks the signature, because it has the alert as it arrived, and the tab says what it found. A match says the alert is **as it was signed**. It does not say who signed it: a certificate can be made by anyone, and MetService's is self-signed with no published way to check it. That the alert is the publisher's comes from where the ETL fetched it, over HTTPS from the publisher's own feed. So there is nothing to set up, and nothing to do when a certificate is renewed.

| Found | What the tab says |
| --- | --- |
| Not signed | Nothing. Most publishers do not sign, and a line would say nothing about the alert |
| Matches | `Signature matches the alert`, in the foot |
| Matches, but the certificate was out of date when the alert was sent | `... but its certificate was out of date when it was sent (valid until <date>)`, in amber, in the foot |
| Could not be checked | `The signature could not be checked`, in the foot |
| **Does not match** | A notice above the alert: `This alert does not match its signature. That can happen when the publisher makes a mistake, or when the alert was changed after it was issued. If this alert matters to a decision, check it with <issuer>.` In amber and not red, because MetService calls its signature a courtesy that "consumers must not reject", and it has let its certificate lapse. The alert is shown as it was sent |

An alert is never hidden because of its signature: an alert that was changed, or signed in a way that cannot be checked, may still be a warning that someone needs.

## The `cap` detail element

The ETL adds one element to the CoT of both the centre point and the polygon marker of each polygon of an alert, so the tab shows whichever is selected, which CloudTAK carries as `properties.extensions.cap` (the fork's `EXTENSION_ELEMENTS` list in `api/common/detail-extensions.ts` names it). ATAK ignores a detail element it does not know. The polygons are not in it: they are the marker's geometry. Version 1:

```xml
<cap version="1" identifier="2.49.0.0.554.0.severeweather.nz.20260417084015053.11" sender="https://www.metservice.com"
     msgType="Update" status="Actual" sent="2026-04-17T08:40:15.000Z" highPriority="false" signature="valid" certificateExpires="2026-10-20T22:45:56.000Z"
     channel="Metservice Public CAP Alerts" rights="Copyright ... Licensed under Creative Commons BY 4.0.">
  <reference sender="https://www.metservice.com" identifier="2.49.0.0.554.0.severeweather.nz.20260416215217405.9" sent="2026-04-16T21:52:17.000Z"/>
  <info category="Met" event="rain" urgency="Future" severity="Moderate" certainty="Likely" responseType="Monitor"
        onset="2026-04-17T22:00:00.000Z" expires="2026-04-18T17:00:00.000Z" senderName="Meteorological Service of New Zealand Limited"
        web="https://metservice.com/warnings/home" colour="#FF8918" colourName="Orange" nextUpdate="2026-04-17T22:00:00.000Z" chanceOfUpgrade="Low">
    <headline>Heavy Rain Warning - Orange</headline>
    <description>Expect 80 to 110 mm of rain...</description>
    <instruction>Action: Clear your drains and gutters...</instruction>
    <area description="Taranaki north of about Eltham, also the King Country" polygons="1" circles="0"/>
  </info>
</cap>
```

| Part | Meaning |
| --- | --- |
| `version` | `1`. The plugin shows a notice for any other value, and does not guess |
| `msgType`, `status` | As CAP has them. Only `Actual` alerts reach the tab, and a `Cancel` is never shown |
| `highPriority` | Whether the alert is high priority under CAP-NZ, as the ETL works it out |
| `signature`, `certificateExpires` | `none`, `valid`, `expired`, `unverified` or `invalid`, and when the signing certificate expires (UTC). A state the plugin does not know, such as one a later version of the ETL adds, is treated as not checked |
| `channel`, `rights` | The feed's title, and the rights it states for its alerts |
| `reference` | The messages this one replaces |
| `info` | One for each `<info>` block of the alert, so one for each language, or each part of an event. The times are UTC. `colour` is the publisher's (`ColourCodeHex`), else the colour of the severity (Minor yellow, Moderate orange, Severe red, Extreme dark red), and the tab uses it only when it is a hex colour. `web` is shown only when it is an https link |
| `headline`, `description`, `instruction` | The texts as the publisher wrote them, as plain text |
| `area` | The name of each area, as the publisher wrote it, and how many polygons and circles it has |

A part that is missing is left out, and XML has no lists, so the plugin treats a single `info`, `area` or `reference` as a list of one.

## Requirements

The [TAK-NZ CloudTAK fork](https://github.com/TAK-NZ/CloudTAK). Without the pieces below the plugin still loads, and each missing piece means there is no tab to show. The times of an alert (when it was issued, starts and ends, the next update, and the date its certificate is valid until) are shown by the app's time formatter (`api.time`), in the time zone and on the clock of the user's settings, with the zone named; a CloudTAK without it shows them in the time zone of the device.

* **Marker tabs** (`cotTabs`) add the tab to a marker's page. A CloudTAK without them gets no tab.
* **The `cap` element reaches the browser** as `properties.extensions.cap`, which needs `cap` in the fork's `EXTENSION_ELEMENTS`. Without it no marker has a tab.
* **etl-capnz** with the element. Markers made by an older version of the ETL have no element and so no tab, until the next run replaces them.

## Install

The plugin is compiled into the CloudTAK web bundle when the CloudTAK image is built. List its URL in the `webPlugins` setting of the CDK context (several plugins can be separated by commas or spaces):

```json
"webPlugins": "https://github.com/TAK-NZ/cloudtak-plugin-capnz.git"
```

The build clones the default branch (`main`) with `--depth 1`. A change to this repository alone does not change the image hash, so re-run the image build with `force_rebuild` or change a file under `api/` or `app/`. Users then choose **Settings → Refresh App**, because the service worker caches the old app.

## Development

Put a clone at `app/plugins/cloudtak-plugin-capnz` inside a CloudTAK checkout of the fork (the folder is git-ignored by CloudTAK). The name must be `cloudtak-plugin-capnz`. A symlink does not work with the tests, because Vitest does not follow it out of the app. The app's own ESLint, `vue-tsc` and Vitest configuration apply:

```bash
npm run lint
npm run check   # vue-tsc for the whole app
npm test
```

The scripts work only from inside `app/plugins/`. The same lint and type checks run when the CloudTAK image is built, so a plugin that fails them breaks the build.

`test/fixtures/` holds alerts as the tab receives them, made by etl-capnz and carried through CloudTAK:

* `metservice-orange` and `metservice-watch`: the two alerts that MetService still serves from its feed, an Orange Heavy Rain Warning and a Heavy Rain Watch of 17 April 2026, which are the examples of the [MetService CAP Feed User Guide](https://www.metservice.com/files/documents/cap/MetService-CAP-Feed-User-Guide-v1.2.pdf) v1.2. Their signatures are MetService's own, and match. `metservice-unsigned` is the first without its signature, and `metservice-tampered` is it with its text changed after it was signed.
* `nema-tsunami`: the Emergency Mobile Alert for the tsunami advisory of 30 July 2025, as NEMA released it under the Official Information Act (OIA-2025/26-0064).
* `synthetic-minimal`, `synthetic-two-languages` and `synthetic-two-parts`: made-up alerts, for what the real ones do not show. No alert from GeoNet or from any other publisher was available, so the tab is made for the standard and not tested against theirs.

## Licence

GNU Affero General Public License v3.0 only. See [LICENSE](LICENSE). This project is not affiliated with MetService, NEMA, GeoNet or any other publisher of alerts, or with the TAK Product Center; see [NOTICE](NOTICE).
