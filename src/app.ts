import { App, LogLevel, type AppOptions } from "@slack/bolt";
import { VercelReceiver } from "@vercel/slack-bolt";
import { helpText, resolveCommand } from "./core/commands.js";
import type { Feature } from "./core/feature.js";
import { createServices, featureContext } from "./core/services.js";
import type { KeyValueStore } from "./core/store.js";

/**
 * Builds the Bolt app and wires every feature into it:
 * listeners, the Home tab, and the /trotter command.
 */
export function createApp(
  features: Feature[],
  root: KeyValueStore,
  /** Extra Bolt options, e.g. for tests. */
  overrides: Partial<AppOptions> = {},
) {
  const receiver = new VercelReceiver({ logLevel: LogLevel.INFO });
  const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    signingSecret: process.env.SLACK_SIGNING_SECRET,
    receiver,
    deferInitialization: true,
    ...overrides,
  });
  const services = createServices(features, root);

  for (const feature of features) feature.register?.(app, featureContext(feature, root, services));

  app.event("app_home_opened", async ({ event, client }) => {
    if (event.tab !== "home") return;
    await services.refreshHome(client, event.user);
  });

  app.command("/trotter", async ({ ack, command, client, respond }) => {
    await ack();
    const reply = async (text: string) => {
      await respond({ response_type: "ephemeral", text });
    };
    const resolved = resolveCommand(features, command.text);
    if (!resolved) {
      await reply(helpText(features));
      return;
    }
    await resolved.command.run({
      ...featureContext(resolved.feature, root, services),
      client,
      userId: command.user_id,
      triggerId: command.trigger_id,
      args: resolved.args,
      reply,
    });
  });

  return { app, receiver, services };
}
