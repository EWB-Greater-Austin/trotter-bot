import type { App, ViewStateValue } from "@slack/bolt";
import type { FeatureContext, SlackClient } from "../../core/feature.js";
import { ACTIONS, BLOCKS, VALUE, VIEWS } from "./ids.js";
import { isValidMonthDay, renderTemplate, USER_PLACEHOLDER } from "./logic.js";
import { BirthdayRepo } from "./repo.js";
import { entryModal, removeModal, settingsModal } from "./views.js";

type StateValues = Record<string, Record<string, ViewStateValue>>;

/** Reads the single input element (action_id "value") in a block. */
function input(values: StateValues, blockId: string): ViewStateValue | undefined {
  return values[blockId]?.[VALUE];
}

const NOT_ADMIN = "Only Trotter Bot admins can do this.";

export async function openSettings(
  client: SlackClient,
  triggerId: string,
  repo: BirthdayRepo,
): Promise<void> {
  await client.views.open({ trigger_id: triggerId, view: settingsModal(await repo.getSettings()) });
}

/** Checks the bot can post in a channel. Returns an error message, or undefined if fine. */
async function channelProblem(client: SlackClient, channelId: string): Promise<string | undefined> {
  try {
    const info = await client.conversations.info({ channel: channelId });
    if (info.channel?.is_archived) return "That channel is archived.";
    if (!info.channel?.is_member) {
      return "Trotter Bot isn't in that channel yet. Open it and type /invite @Trotter Bot.";
    }
    return undefined;
  } catch {
    return "Trotter Bot can't see that channel. Open it and type /invite @Trotter Bot.";
  }
}

export function registerHandlers(app: App, ctx: FeatureContext): void {
  const repo = new BirthdayRepo(ctx.store);

  /** Acks a button click and opens a modal, but only for admins. */
  const adminButton = (
    actionId: string,
    open: (client: SlackClient, triggerId: string) => Promise<void>,
  ) =>
    app.action(actionId, async ({ ack, body, client }) => {
      await ack();
      if (!("trigger_id" in body) || !(await ctx.isAdmin(body.user.id))) return;
      await open(client, body.trigger_id);
    });

  adminButton(ACTIONS.editSettings, (client, triggerId) => openSettings(client, triggerId, repo));
  adminButton(ACTIONS.add, (client, triggerId) =>
    client.views.open({ trigger_id: triggerId, view: entryModal() }).then(() => undefined),
  );
  adminButton(ACTIONS.remove, (client, triggerId) =>
    client.views.open({ trigger_id: triggerId, view: removeModal() }).then(() => undefined),
  );

  app.action(ACTIONS.test, async ({ ack, body, client }) => {
    await ack();
    const userId = body.user.id;
    if (!(await ctx.isAdmin(userId))) return;
    const settings = await repo.getSettings();
    const dm = (text: string) => client.chat.postMessage({ channel: userId, text });
    if (!settings.channelId) {
      await dm("Pick a channel in the birthday settings before sending a test.");
      return;
    }
    try {
      await client.chat.postMessage({
        channel: settings.channelId,
        text: `_(Test message)_ ${renderTemplate(settings.template, userId)}`,
      });
      await dm(`Sent a test birthday message to <#${settings.channelId}>.`);
    } catch (error) {
      const code = (error as { data?: { error?: string } }).data?.error ?? String(error);
      await dm(`Couldn't post to <#${settings.channelId}> (\`${code}\`). Is Trotter Bot invited?`);
    }
  });

  app.view(VIEWS.settings, async ({ ack, body, view, client }) => {
    const values: StateValues = view.state.values;
    if (!(await ctx.isAdmin(body.user.id))) {
      await ack({ response_action: "errors", errors: { [BLOCKS.channel]: NOT_ADMIN } });
      return;
    }
    const channelId = input(values, BLOCKS.channel)?.selected_conversation ?? undefined;
    const sendHour = Number(input(values, BLOCKS.hour)?.selected_option?.value ?? 9);
    const template = (input(values, BLOCKS.template)?.value ?? "").trim();
    const enabled = (input(values, BLOCKS.enabled)?.selected_options ?? []).length > 0;

    const errors: Record<string, string> = {};
    if (!template.includes(USER_PLACEHOLDER)) {
      errors[BLOCKS.template] = `Include ${USER_PLACEHOLDER} so the person gets mentioned.`;
    }
    if (!channelId) errors[BLOCKS.channel] = "Pick a channel.";
    else {
      const problem = await channelProblem(client, channelId);
      if (problem) errors[BLOCKS.channel] = problem;
    }
    if (Object.keys(errors).length) {
      await ack({ response_action: "errors", errors });
      return;
    }
    await ack();
    await repo.saveSettings({ channelId, sendHour, template, enabled });
    await ctx.refreshHome(client, body.user.id);
  });

  app.view(VIEWS.entry, async ({ ack, body, view, client }) => {
    const values: StateValues = view.state.values;
    if (!(await ctx.isAdmin(body.user.id))) {
      await ack({ response_action: "errors", errors: { [BLOCKS.user]: NOT_ADMIN } });
      return;
    }
    const userId = input(values, BLOCKS.user)?.selected_user;
    const month = Number(input(values, BLOCKS.month)?.selected_option?.value);
    const day = Number(input(values, BLOCKS.day)?.selected_option?.value);
    if (!userId) {
      await ack({ response_action: "errors", errors: { [BLOCKS.user]: "Pick a member." } });
      return;
    }
    if (!isValidMonthDay(month, day)) {
      await ack({
        response_action: "errors",
        errors: { [BLOCKS.day]: "That day doesn't exist in the chosen month." },
      });
      return;
    }
    await ack();
    await repo.setBirthday(userId, { month, day });
    await ctx.refreshHome(client, body.user.id);
  });

  app.view(VIEWS.remove, async ({ ack, body, view, client }) => {
    const values: StateValues = view.state.values;
    const userId = input(values, BLOCKS.user)?.selected_user;
    if (!(await ctx.isAdmin(body.user.id))) {
      await ack({ response_action: "errors", errors: { [BLOCKS.user]: NOT_ADMIN } });
      return;
    }
    const entries = await repo.getEntries();
    if (!userId || !(userId in entries)) {
      await ack({
        response_action: "errors",
        errors: { [BLOCKS.user]: "This member has no birthday on file." },
      });
      return;
    }
    await ack();
    await repo.removeBirthday(userId);
    await ctx.refreshHome(client, body.user.id);
  });
}
