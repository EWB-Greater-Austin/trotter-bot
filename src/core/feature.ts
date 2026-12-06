import type { App, Logger, types, webApi } from "@slack/bolt";
import type { KeyValueStore } from "./store.js";

export type SlackClient = webApi.WebClient;
export type Blocks = (types.KnownBlock | types.Block)[];

/** Shared services every feature can use. */
export interface CoreServices {
  isAdmin(userId: string): Promise<boolean>;
  getAdmins(): Promise<string[]>;
  /** Re-renders a user's App Home tab, e.g. after a modal saves. */
  refreshHome(client: SlackClient, userId: string): Promise<void>;
}

export interface FeatureContext extends CoreServices {
  /** Storage scoped to this feature: keys are prefixed with the feature id. */
  store: KeyValueStore;
}

export interface HomeContext extends FeatureContext {
  client: SlackClient;
  userId: string;
  admin: boolean;
}

export interface JobContext extends FeatureContext {
  client: SlackClient;
  logger: Logger;
  /** The nominal time this run was scheduled for (without jitter). */
  scheduledAt: Date;
}

export interface CommandContext extends FeatureContext {
  client: SlackClient;
  userId: string;
  triggerId: string;
  /** Text after the subcommand, e.g. "/trotter birthdays foo" → "foo". */
  args: string;
  /** Replies privately to the person who ran the command. */
  reply(text: string): Promise<void>;
}

export interface SubCommand {
  description: string;
  run(ctx: CommandContext): Promise<void>;
}

/**
 * A pluggable piece of bot functionality. To add a feature, create a folder under
 * src/features/ that exports one of these, then list it in src/features/index.ts.
 */
export interface Feature {
  /** Unique, lowercase id. Also the storage namespace and the action_id prefix. */
  id: string;
  /** Human-readable name shown in help text. */
  name: string;
  /** Registers Slack listeners: buttons (app.action), modals (app.view), events. */
  register?(app: App, ctx: FeatureContext): void;
  /** Blocks for this feature's panel on the App Home tab. */
  homeSection?(ctx: HomeContext): Promise<Blocks>;
  /** Subcommands under /trotter, keyed by name (e.g. "birthdays"). */
  commands?: Record<string, SubCommand>;
  /** Work to do on the shared schedules defined in vercel.json. */
  jobs?: {
    hourly?(ctx: JobContext): Promise<void>;
    monthly?(ctx: JobContext): Promise<void>;
  };
}
