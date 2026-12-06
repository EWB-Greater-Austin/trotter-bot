import type { types } from "@slack/bolt";
import type { Blocks } from "../../core/feature.js";
import { hourLabel, monthName } from "../../core/time.js";
import { ACTIONS, BLOCKS, VALUE, VIEWS } from "./ids.js";
import {
  displayMonthDay,
  groupByMonth,
  parseMonthDay,
  USER_PLACEHOLDER,
  type BirthdayEntries,
} from "./logic.js";
import type { BirthdaySettings } from "./repo.js";

type Option = types.PlainTextOption;

const text = (value: string) => ({ type: "plain_text" as const, text: value });
const option = (label: string, value: string): Option => ({ text: text(label), value });

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => option(hourLabel(h), String(h)));
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => option(monthName(i + 1), String(i + 1)));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => option(String(i + 1), String(i + 1)));
const ENABLED_OPTION = option("Post birthday messages", "on");

function statusLine(settings: BirthdaySettings): string {
  const where = settings.channelId ? `<#${settings.channelId}>` : "_no channel set_";
  const state = settings.enabled ? "On" : "Paused";
  return `*Status:* ${state} · posts in ${where} at ${hourLabel(settings.sendHour)} Central`;
}

export function adminHomeSection(settings: BirthdaySettings, entries: BirthdayEntries): Blocks {
  const quoted = settings.template
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  const blocks: Blocks = [
    {
      type: "section",
      text: { type: "mrkdwn", text: `*🎂 Birthdays*\n${statusLine(settings)}\n${quoted}` },
      accessory: {
        type: "button",
        action_id: ACTIONS.editSettings,
        text: text("Edit settings"),
      },
    },
  ];
  if (!settings.channelId) {
    blocks.push({
      type: "context",
      elements: [
        { type: "mrkdwn", text: "⚠️ Pick a channel in *Edit settings* to start posting." },
      ],
    });
  }
  blocks.push({
    type: "actions",
    elements: [
      {
        type: "button",
        action_id: ACTIONS.add,
        style: "primary",
        text: text("Add / change birthday"),
      },
      { type: "button", action_id: ACTIONS.remove, text: text("Remove birthday") },
      { type: "button", action_id: ACTIONS.test, text: text("Send test message") },
    ],
  });

  const groups = groupByMonth(entries);
  const count = Object.keys(entries).length;
  blocks.push({
    type: "context",
    elements: [{ type: "mrkdwn", text: `${count} birthday${count === 1 ? "" : "s"} on file` }],
  });
  for (const [month, list] of groups) {
    const lines = list.map((b) => `• ${b.birthday.day}: <@${b.userId}>`).join("\n");
    blocks.push({
      type: "section",
      text: { type: "mrkdwn", text: `*${monthName(month)}*\n${lines}` },
    });
  }
  return blocks;
}

export function memberHomeSection(
  settings: BirthdaySettings,
  ownBirthday: string | undefined,
): Blocks {
  const parsed = ownBirthday ? parseMonthDay(ownBirthday) : undefined;
  const where = settings.channelId ? ` in <#${settings.channelId}>` : "";
  const mine = parsed
    ? `Your birthday is on file as *${displayMonthDay(parsed)}*.`
    : "Your birthday isn't on file yet. Ask a Trotter Bot admin to add it.";
  return [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*🎂 Birthdays*\nTrotter Bot wishes members a happy birthday${where}.\n${mine}`,
      },
    },
  ];
}

export function settingsModal(settings: BirthdaySettings): types.ModalView {
  return {
    type: "modal",
    callback_id: VIEWS.settings,
    title: text("Birthday settings"),
    submit: text("Save"),
    close: text("Cancel"),
    blocks: [
      {
        type: "input",
        block_id: BLOCKS.channel,
        label: text("Channel"),
        hint: text("Invite Trotter Bot to the channel first: type /invite @Trotter Bot there."),
        element: {
          type: "conversations_select",
          action_id: VALUE,
          filter: { include: ["public", "private"], exclude_bot_users: true },
          ...(settings.channelId ? { initial_conversation: settings.channelId } : {}),
        },
      },
      {
        type: "input",
        block_id: BLOCKS.hour,
        label: text("Time to post (Central)"),
        element: {
          type: "static_select",
          action_id: VALUE,
          options: HOUR_OPTIONS,
          initial_option: HOUR_OPTIONS[settings.sendHour],
        },
      },
      {
        type: "input",
        block_id: BLOCKS.template,
        label: text("Message"),
        hint: text(`Write ${USER_PLACEHOLDER} where the person's @-mention should go.`),
        element: {
          type: "plain_text_input",
          action_id: VALUE,
          multiline: true,
          max_length: 1000,
          initial_value: settings.template,
        },
      },
      {
        type: "input",
        block_id: BLOCKS.enabled,
        optional: true,
        label: text("Status"),
        element: {
          type: "checkboxes",
          action_id: VALUE,
          options: [ENABLED_OPTION],
          ...(settings.enabled ? { initial_options: [ENABLED_OPTION] } : {}),
        },
      },
    ],
  };
}

export function entryModal(): types.ModalView {
  return {
    type: "modal",
    callback_id: VIEWS.entry,
    title: text("Add birthday"),
    submit: text("Save"),
    close: text("Cancel"),
    blocks: [
      {
        type: "input",
        block_id: BLOCKS.user,
        label: text("Member"),
        hint: text("If this person already has a birthday on file, it will be replaced."),
        element: { type: "users_select", action_id: VALUE },
      },
      {
        type: "input",
        block_id: BLOCKS.month,
        label: text("Month"),
        element: { type: "static_select", action_id: VALUE, options: MONTH_OPTIONS },
      },
      {
        type: "input",
        block_id: BLOCKS.day,
        label: text("Day"),
        element: { type: "static_select", action_id: VALUE, options: DAY_OPTIONS },
      },
    ],
  };
}

export function removeModal(): types.ModalView {
  return {
    type: "modal",
    callback_id: VIEWS.remove,
    title: text("Remove birthday"),
    submit: text("Remove"),
    close: text("Cancel"),
    blocks: [
      {
        type: "input",
        block_id: BLOCKS.user,
        label: text("Member"),
        element: { type: "users_select", action_id: VALUE },
      },
    ],
  };
}

/** Text for the monthly DM to admins. */
export function previewText(
  month: number,
  list: { userId: string; birthday: { month: number; day: number }; observed: { day: number } }[],
  settings: BirthdaySettings,
): string {
  const header = `🎂 *Birthdays in ${monthName(month)}*`;
  const body = list.length
    ? list
        .map((b) => {
          const moved =
            b.birthday.day !== b.observed.day ? ` (Feb 29, celebrated on the 28th this year)` : "";
          return `• ${monthName(month).slice(0, 3)} ${b.observed.day}: <@${b.userId}>${moved}`;
        })
        .join("\n")
    : "_No birthdays on file this month._";
  const warnings = [
    !settings.enabled ? "⚠️ Birthday messages are *paused*." : "",
    !settings.channelId ? "⚠️ No channel is set, so nothing will be posted." : "",
  ].filter(Boolean);
  return [header, body, ...warnings, "_Manage birthdays from the Trotter Bot Home tab._"].join(
    "\n\n",
  );
}
