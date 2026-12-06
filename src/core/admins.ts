import { ownerSlackId } from "../config.js";
import { getStoredAdmins, setStoredAdmins } from "./auth.js";
import type { Feature } from "./feature.js";
import { CORE_NAMESPACE } from "./services.js";

const ACTION_MANAGE = "core:manage_admins";
const VIEW_ADMINS = "core:admins_submit";
const BLOCK_ADMINS = "admins";

/** Built-in feature: shows and edits the list of Trotter Bot admins. */
export const adminsFeature: Feature = {
  id: CORE_NAMESPACE,
  name: "Admins",

  async homeSection({ admin, store }) {
    if (!admin) return [];
    const owner = ownerSlackId();
    const stored = (await getStoredAdmins(store)).filter((id) => id !== owner);
    const names = stored.length ? stored.map((id) => `<@${id}>`).join(", ") : "_none yet_";
    return [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: `*🔑 Admins*\n${owner ? `Owner: <@${owner}>\n` : ""}Admins: ${names}`,
        },
        accessory: {
          type: "button",
          action_id: ACTION_MANAGE,
          text: { type: "plain_text", text: "Manage admins" },
        },
      },
    ];
  },

  register(app, ctx) {
    app.action(ACTION_MANAGE, async ({ ack, body, client }) => {
      await ack();
      if (!(await ctx.isAdmin(body.user.id)) || !("trigger_id" in body)) return;
      const stored = await getStoredAdmins(ctx.store);
      await client.views.open({
        trigger_id: body.trigger_id,
        view: {
          type: "modal",
          callback_id: VIEW_ADMINS,
          title: { type: "plain_text", text: "Trotter Bot admins" },
          submit: { type: "plain_text", text: "Save" },
          close: { type: "plain_text", text: "Cancel" },
          blocks: [
            {
              type: "input",
              block_id: BLOCK_ADMINS,
              optional: true,
              label: { type: "plain_text", text: "Admins" },
              hint: {
                type: "plain_text",
                text: "Admins can change birthdays and bot settings. The owner is always an admin.",
              },
              element: {
                type: "multi_users_select",
                action_id: "value",
                ...(stored.length ? { initial_users: stored } : {}),
              },
            },
          ],
        },
      });
    });

    app.view(VIEW_ADMINS, async ({ ack, body, view, client }) => {
      if (!(await ctx.isAdmin(body.user.id))) {
        await ack({
          response_action: "errors",
          errors: { [BLOCK_ADMINS]: "Only admins can change this." },
        });
        return;
      }
      await ack();
      const selected = view.state.values[BLOCK_ADMINS]?.value?.selected_users ?? [];
      await setStoredAdmins(ctx.store, selected);
      await ctx.refreshHome(client, body.user.id);
    });
  },
};
