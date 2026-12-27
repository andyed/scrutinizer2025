# Study file reference

A study file describes one moderated Scrutinizer session: 2 to 8 tasks in the order the participant does them, the rendering settings for each, and notes for the moderator. It is a JSON file you keep with the study. The `scrutinizer-study` CLI checks it and turns it into a Study Link, the `scrutinizer://v1/session/start?...` URL that the participant's copy of Scrutinizer opens.

This page is enough to write a study file without reading the source. Three complete files are in [Worked studies](#worked-studies).

## Write, check, run

```bash
# 1. Check the file. Exit code 0 means valid, 1 means the file has errors.
npm run study -- validate my-study.json

# 2. Print one link per participant and write the moderator's sheet.
npm run study -- link my-study.json --participant p01 --participant p02 --packet my-study-packet.md

# 3. List every field and allowed value for the version you have installed.
npm run study -- schema --json
```

Run these from a scrutinizer2025 checkout. `npm run study -- <args>` is `node cli/scrutinizer-study.js <args>`.

The CLI checks every value with the parser the app runs (`shared/study-deep-link.js`), so a file that validates is a link the same version of the app accepts. The validator checks syntax only. It does not load the pages, and it cannot tell whether the tasks are good ones.

## The file

```json
{
  "study_file": 1,
  "session_id": "nav-study",
  "defaults": { "mode": 12, "fovea_radius_px": 45 },
  "tasks": [
    { "url": "https://example.com/", "instructions": "Update the address your bills are sent to." },
    { "url": "https://example.com/help", "fovea_radius_px": 90 }
  ]
}
```

Rules that apply to the whole file:

- It is JSON. Comments and trailing commas are errors.
- Field names are lower case with underscores, exactly as written here. A field this page does not list is an error, so a misspelled name is reported and never ignored.
- Integers and booleans are JSON integers and booleans: `"mode": 12` and `"enabled": false`. `"mode": "12"` is an error.
- Leave an optional field out to leave it unset. `null` is an error everywhere, and empty text is an error in every field that goes into the link.
- If a key appears twice in one object, JSON keeps the last one and the validator never sees the first.

### Study fields

| Field | Required | Type | Rule | Meaning |
|---|---|---|---|---|
| `study_file` | Yes | integer | Must be `1` | The study file format version. |
| `tasks` | Yes | array | 2 to 8 task objects | The tasks, in the order the participant does them. |
| `session_id` | No | string | [Identifier](#identifiers) | Your name for the session. It is in the link and in the session summary file name. |
| `participant_id` | No | string | [Identifier](#identifiers) | An anonymous participant code. Usually left out of the file and given with `--participant`. See [Participant codes](#participant-codes). |
| `defaults` | No | object | Only [setting fields](#setting-fields) | Settings for every task that does not set its own. |
| `title` | No | string | Any text | Heading of the moderator packet. Not in the link. |
| `notes` | No | string | Any text | Notes for the moderator, printed at the top of the packet. Not in the link. |

### Task fields

| Field | Required | Type | Rule | Meaning |
|---|---|---|---|---|
| `url` | Yes | string | Complete `http://` or `https://` URL, at most 4096 characters, no `user:password@` part | The page the task starts on. |
| `task_id` | No | string | [Identifier](#identifiers) | Your name for the task. It is in the link and in the session summary. |
| `instructions` | No | string | 1 to 500 characters, plain text | What the participant is asked to do. Shown on the screen before the task and in the toolbar during it. |
| `fovea_radius_px`, `mode`, `enabled`, `comfort_mode`, `visual_memory_limit` | No | | [Setting fields](#setting-fields) | This task's own value, replacing the session default for this task only. |
| `success` | No | string | Any text | What counts as completing the task. Printed in the packet. Not in the link. |
| `notes` | No | string | Any text | Notes for the moderator about this task. Printed in the packet. Not in the link. |

`instructions` is counted in UTF-16 units, so most emoji count as two. Markup is shown as typed, never rendered.

A study with one task is a task link (`scrutinizer://v1/task/start`), which the study file does not produce.

### Setting fields

The same five fields go in `defaults` and in any task.

| Field | Type | Allowed values | Meaning |
|---|---|---|---|
| `fovea_radius_px` | integer | `20`, `45`, `70`, `90`, `110`, `130`, `180`, `300`, `450` | Radius of the clear area around the pointer, in pixels. |
| `mode` | integer | A [mode id](#modes) | Which peripheral rendering model draws the rest of the page. |
| `enabled` | boolean | `true`, `false` | Whether peripheral rendering is on. `false` shows the page unaltered. |
| `comfort_mode` | boolean | `true`, `false` | Comfort Mode, which widens the clear area by about one degree. |
| `visual_memory_limit` | integer | `0`, `5`, `10`, `-1`, `20` | Visual Memory. The app's menu names them: `0` Off, `5` Limited (5 fixations), `10` Extended (10 fixations), `-1` Infinite, `20` Inhibition of Return (10 fixations). |

A setting is resolved for each task in this order, later winning: the settings the app had when the link was opened, then `defaults`, then the task's own fields. A setting that neither `defaults` nor the task names is whatever the participant's copy of the app was last set to, so name every setting the study depends on.

The radius values are the entries of the app's Foveal Radius menu. The validator accepts any allowed value. Which one suits a study is a design decision this page does not make for you.

### Modes

| id | Mode | Category |
|---:|---|---|
| 0 | High-Key Ghosting | research |
| 1 | Biological (Purkinje Darkening) | research |
| 2 | Frosted Glass (iOS) | research |
| 3 | Blueprint (ARIA Wireframe) | presentation |
| 4 | Minecraft (Block Pooling) | presentation |
| 5 | Drunken Reading | presentation |
| 6 | Log-Polar MIP — Color Only (Blauch 2026) | research |
| 7 | Legacy v1.6 (Comparison) | research |
| 8 | Minecraft Eyeball (Polar Pooling) | presentation |
| 9 | Congestion-Gated Pooling | experimental |
| 10 | Peripheral Texture Synthesis (Tier 2.5) | default |
| 12 | FOVI Cortical Grid (Blauch) | default |
| 14 | Pyramid Mongrel (Tier 2.75) | research |
| 15 | TTM Cortical Pooling (Tier 3 — research) | research |
| 16 | Text Baseline (Pre-DOM-Aware) | research |
| 17 | Structural Chrome Suppression (V1 length-tuning) | research |
| 20 | DOM-Aware Text (Procedural) | research |

Ids 11, 13, 18 and 19 do not exist. The list comes from `shared/modes.json`; `npm run study -- schema` prints it for the version you have.

### Identifiers

`session_id`, `participant_id` and `task_id` are 1 to 128 characters from `A-Z`, `a-z`, `0-9`, `.`, `_` and `-`. No spaces.

### Link length

The whole link may be at most 8192 characters. `validate` reports how much a file uses: `valid. 3 tasks, link 550 of 8192 characters.` Text is percent-encoded in the link, so punctuation and non-ASCII characters in `url` and `instructions` cost several characters each. `success`, `notes` and `title` cost nothing, because they are not in the link.

## Participant codes

A participant code is an anonymous label such as `p01`. Never use a name, an email address or anything else that identifies the person.

There are three ways to supply one:

- **`--participant` on the command line** (usual). `link my-study.json --participant p01 --participant p02` prints one link per code, in the order given. The file stays the same for everyone.
- **Neither.** The link carries no code, and the consent screen that opens every session asks for one. One link then serves a walk-up queue.
- **`participant_id` in the file.** Every link built from the file carries that code, unless `--participant` replaces it.

## Commands

| Command | Output | Exit code |
|---|---|---|
| `validate <file>` | `valid.` with the task count and link length, or each error on its own line | 0 valid, 1 errors |
| `validate <file> --json` | `{ ok, file, tasks, link_length, link_max_length }` or `{ ok: false, file, errors }` | 0 valid, 1 errors |
| `link <file>` | The link, alone on stdout | 0, or 1 if the file has errors |
| `link <file> --participant <code>` | One link per `--participant`, one per line | 0, or 1 for a bad code |
| `link <file> --packet <out.md>` | Also writes the moderator packet as Markdown | 0 |
| `link <file> --json` | `{ ok, file, links: [{ participant_id, link }], packet }` | 0, or 1 |
| `schema`, `schema --json` | Every field and allowed value | 0 |

Exit code 2 means the command itself was wrong: an unknown option, a missing file name, or a file that could not be read or written.

The moderator packet lists the link for each participant, the session settings, and for each task its page, its own settings, the instructions, what counts as success, the moderator notes, an outcome line to tick and space for observations.

## Errors

Each error has a code, the path of the field it is in, and a message:

```text
bad.json: 5 errors
  session_id  INVALID_PARAMETER  The session ID contains unsupported characters or is too long.
  defaults.fovea_radius_px  INVALID_PARAMETER  The requested foveal radius is not supported.
  defaults.mode  INVALID_PARAMETER  The requested Scrutinizer mode is not supported.
  tasks[0].url  UNSAFE_TARGET_URL  The task page must be a complete http or https URL.
  tasks[1].instructions  INVALID_PARAMETER  The task instructions are empty or too long.
```

Paths count tasks from zero: `tasks[0]` is the first task. An error about the file as a whole shows `(file)` where the path would be. With `--json`, errors are `{ "code", "path", "message" }` objects.

Checking happens in two passes. Shape errors, the first table below, are all reported together, and no value is checked until the shape is right. Then every field with a bad value is reported. A file with both kinds needs two runs.

### Shape errors

| Code | Cause | Fix |
|---|---|---|
| `INVALID_JSON` | The text is not JSON. | Fix the syntax the message points at. |
| `NOT_AN_OBJECT` | The file's top level is not a `{ }` object. | Wrap the study in an object. |
| `MISSING_FIELD` | `study_file` or `tasks` is absent. | Add it. |
| `UNSUPPORTED_STUDY_FILE_VERSION` | `study_file` is an integer other than `1`. | Set it to `1`. |
| `UNKNOWN_FIELD` | A field this page does not list, or a setting field placed somewhere it does not belong. | Correct the spelling or remove it. |
| `WRONG_TYPE` | A value has the wrong JSON type, such as `"12"` for `12`, `1` for `true`, `12.5` for an integer, or `null`. | Use the type in the tables above. |
| `TOO_FEW_TASKS` | Fewer than 2 tasks. | Add a task. |
| `TOO_MANY_TASKS` | More than 8 tasks. | Split the study into two files. |

### Value errors

| Code | Cause | Fix |
|---|---|---|
| `MISSING_TARGET_URL` | A task has no `url`, or it is empty. | Give the task a page. |
| `UNSAFE_TARGET_URL` | `url` is not a complete `http` or `https` URL, or it contains `user:password@`. `example.com/account` fails for lack of `https://`. | Write the full URL. |
| `INVALID_PARAMETER` | A value is outside its rule: an identifier with a space or over 128 characters, empty or over-long `instructions`, a `url` over 4096 characters, or a setting value that is not in its allowed list. The message says which. | Use an allowed value. |
| `LINK_TOO_LONG` | The finished link is over 8192 characters. Reported for the whole file, or for a participant code that pushes it over. | Shorten `instructions` or URLs, or split the study. |
| `ROUND_TRIP_MISMATCH` | The link, read back, did not match the file. This is a fault in the tool, not in your file. | Report it with the file. |

### Codes a study file cannot cause

The app's parser has seven more codes. The CLI builds the link itself, so they appear only when a link was edited by hand: `INVALID_URL`, `UNSUPPORTED_SCHEME`, `UNSUPPORTED_VERSION`, `UNSUPPORTED_ROUTE`, `UNKNOWN_PARAMETER`, `DUPLICATE_PARAMETER` and `NON_CONTIGUOUS_TASKS`.

## What the app does with the link

This section summarizes [the session spec](specs/usability-study-multi-task-sessions.md), which is the authority.

- The app checks the whole link before doing anything. One bad task means nothing starts.
- A consent screen opens every session. If the participant declines, nothing is recorded.
- Before each task, a screen shows "Task 2 of 5", the full instructions and a Begin button, with peripheral rendering off so the text reads normally. The task's settings apply when Begin is pressed.
- Visual Memory is cleared at the start of each task.
- Done ends the task and moves to the next. Done records that the task ended, not whether the participant succeeded. Record success yourself on the packet, against the `success` text.
- There is no way to skip a task. The moderator can press Done, or end the whole session from the application menu.
- When the session ends, the app's settings return to what they were before the link was opened.
- A summary with each task's start time, end time, duration and final page is written to `<userData>/study-sessions/<session_id or "session">-<start time>-summary.json` on the participant's machine.

The order of tasks is the order in the file, for every participant. To vary the order between participants, make one file per order, each with its own `session_id`.

## Writing the tasks

The validator cannot check any of this. These are ordinary practices for moderated usability tests:

- Describe a goal in the participant's terms, and leave out the label of the control that achieves it. "Update the address your bills are sent to" tests the page; "Click Billing" does not.
- Give each task one goal with an end the moderator can see, and write that end in `success`.
- Start each task from a `url` that does not depend on what the participant did in the task before. If a page keeps state, such as a signed-in account or a filled cart, say how to reset it in the task's `notes`.
- The pages are loaded live from the network on the participant's machine. A page that needs a sign-in needs one there too.

## Worked studies

Each of these is a file in `cli/examples/` and validates as written.

### 1. The smallest study

Two tasks and nothing else. The app's current settings apply, and the consent screen asks for the participant code.

<!-- example: cli/examples/study-minimal.json -->
```json
{
  "study_file": 1,
  "tasks": [
    {
      "url": "https://example.com/",
      "instructions": "You want to know what this site is for. Find out."
    },
    {
      "url": "https://example.org/",
      "instructions": "Find who to contact about this site."
    }
  ]
}
```

```bash
npm run study -- link cli/examples/study-minimal.json
```

### 2. A navigation study with a moderator packet

Three tasks on one site under fixed settings, with success criteria and reset notes for the moderator. The last task widens the clear area for itself only.

<!-- example: cli/examples/example-study.json -->
```json
{
  "study_file": 1,
  "title": "Example: finding account settings",
  "session_id": "example-nav-study",
  "notes": "A template. Replace the pages and wording with your own before running a session.",
  "defaults": {
    "mode": 12,
    "fovea_radius_px": 45,
    "visual_memory_limit": 5
  },
  "tasks": [
    {
      "url": "https://example.com/",
      "task_id": "find-billing",
      "instructions": "You moved house last month. Update the address your bills are sent to.",
      "success": "Reaches the billing address form."
    },
    {
      "url": "https://example.com/",
      "task_id": "find-export",
      "instructions": "You want a copy of everything this service has stored about you. Find out how to get it.",
      "success": "Reaches the data export page.",
      "notes": "Reset to the home page before this task if the participant ended task 1 deep in settings."
    },
    {
      "url": "https://example.com/",
      "task_id": "close-account",
      "instructions": "Find how to close your account.",
      "fovea_radius_px": 90,
      "success": "Reaches the account closure page."
    }
  ]
}
```

```bash
npm run study -- link cli/examples/example-study.json --participant p01 --participant p02 --packet nav-study-packet.md
```

This prints two links and writes one packet that lists both.

### 3. An unaltered task beside rendered ones

The first task turns peripheral rendering off, so the participant sees the page as any browser shows it. The other two run under the session defaults, and the third changes two settings for itself. `defaults` names all five settings, so nothing depends on how the participant's app was last set.

The file fixes one order. Its `notes` tell the moderator how to make the second order.

<!-- example: cli/examples/study-baseline-comparison.json -->
```json
{
  "study_file": 1,
  "title": "Pricing page: unaltered page first, then the peripheral rendering",
  "session_id": "pricing-baseline-a",
  "notes": "Order A: the unaltered task comes first. Copy this file, move the first task to the end and change session_id to pricing-baseline-b for the other half of the participants.",
  "defaults": {
    "mode": 12,
    "fovea_radius_px": 45,
    "enabled": true,
    "comfort_mode": false,
    "visual_memory_limit": 0
  },
  "tasks": [
    {
      "url": "https://example.com/pricing",
      "task_id": "plan-for-five-unaltered",
      "instructions": "Your team has five people. Find the cheapest plan that covers all of you.",
      "enabled": false,
      "success": "Names the plan and its monthly price.",
      "notes": "Peripheral rendering is off for this task. The page looks as it does in any browser."
    },
    {
      "url": "https://example.com/pricing",
      "task_id": "plan-with-sso",
      "instructions": "Your company requires single sign-on. Find the cheapest plan that includes it.",
      "success": "Names the plan and its monthly price."
    },
    {
      "url": "https://example.com/pricing",
      "task_id": "plan-with-audit-logs-wide",
      "instructions": "A colleague needs audit logs as well. Find the cheapest plan that includes them.",
      "fovea_radius_px": 110,
      "visual_memory_limit": 5,
      "success": "Names the plan and its monthly price.",
      "notes": "Wider clear area, and Visual Memory limited to 5 fixations."
    }
  ]
}
```

```bash
npm run study -- validate cli/examples/study-baseline-comparison.json
```
