import type { Feature, SubCommand } from "./feature.js";

export interface ResolvedCommand {
  feature: Feature;
  command: SubCommand;
  args: string;
}

/** Splits "/trotter birthdays rest of text" into the matching subcommand and its args. */
export function resolveCommand(features: Feature[], text: string): ResolvedCommand | undefined {
  const [name = "", ...rest] = text.trim().split(/\s+/);
  for (const feature of features) {
    const command = feature.commands?.[name.toLowerCase()];
    if (command) return { feature, command, args: rest.join(" ") };
  }
  return undefined;
}

export function helpText(features: Feature[]): string {
  const lines = features.flatMap((f) =>
    Object.entries(f.commands ?? {}).map(([name, c]) => `• \`/trotter ${name}\`: ${c.description}`),
  );
  return [
    "*Trotter Bot commands*",
    ...lines,
    "• `/trotter help`: show this message",
    "",
    "Admins can also manage everything from the bot's *Home* tab.",
  ].join("\n");
}
