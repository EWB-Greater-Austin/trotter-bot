import type { Blocks, CoreServices, Feature, SlackClient } from "./feature.js";
import { scoped, type KeyValueStore } from "./store.js";

/** Builds the full App Home tab: a header, then one section per feature. */
export async function buildHome(
  client: SlackClient,
  userId: string,
  features: Feature[],
  root: KeyValueStore,
  services: CoreServices,
): Promise<Blocks> {
  const admin = await services.isAdmin(userId);
  const blocks: Blocks = [
    { type: "header", text: { type: "plain_text", text: "🐴 Trotter Bot" } },
    {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: admin
            ? "You're a Trotter Bot admin. Changes here apply to the whole workspace."
            : "Trotter Bot helps run the EWB Greater Austin workspace.",
        },
      ],
    },
  ];
  for (const feature of features) {
    if (!feature.homeSection) continue;
    const section = await feature.homeSection({
      ...services,
      store: scoped(root, feature.id),
      client,
      userId,
      admin,
    });
    if (section.length) blocks.push({ type: "divider" }, ...section);
  }
  return blocks;
}

export async function publishHome(
  client: SlackClient,
  userId: string,
  features: Feature[],
  root: KeyValueStore,
  services: CoreServices,
): Promise<void> {
  const blocks = await buildHome(client, userId, features, root, services);
  await client.views.publish({ user_id: userId, view: { type: "home", blocks } });
}
