/** Slack action, view, and block IDs. Prefixed with the feature id to avoid clashes. */
export const ACTIONS = {
  editSettings: "birthdays:edit_settings",
  add: "birthdays:add",
  remove: "birthdays:remove",
  test: "birthdays:test",
} as const;

export const VIEWS = {
  settings: "birthdays:settings_submit",
  entry: "birthdays:entry_submit",
  remove: "birthdays:remove_submit",
} as const;

export const BLOCKS = {
  channel: "channel",
  hour: "hour",
  template: "template",
  enabled: "enabled",
  user: "user",
  month: "month",
  day: "day",
} as const;

/** Every input element uses this action_id; blocks are told apart by block_id. */
export const VALUE = "value";
