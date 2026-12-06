import type { Feature } from "../../core/feature.js";
import { openSettings, registerHandlers } from "./handlers.js";
import { postTodaysBirthdays, sendMonthlyPreview } from "./jobs.js";
import { BirthdayRepo } from "./repo.js";
import { adminHomeSection, memberHomeSection } from "./views.js";

export const birthdaysFeature: Feature = {
  id: "birthdays",
  name: "Birthdays",

  register: registerHandlers,

  async homeSection({ store, admin, userId }) {
    const repo = new BirthdayRepo(store);
    const [settings, entries] = await Promise.all([repo.getSettings(), repo.getEntries()]);
    return admin
      ? adminHomeSection(settings, entries)
      : memberHomeSection(settings, entries[userId]);
  },

  commands: {
    birthdays: {
      description: "open the birthday settings (admins only)",
      async run({ store, userId, isAdmin, client, triggerId, reply }) {
        if (!(await isAdmin(userId))) {
          await reply("Only Trotter Bot admins can change birthday settings.");
          return;
        }
        await openSettings(client, triggerId, new BirthdayRepo(store));
      },
    },
  },

  jobs: {
    hourly: (ctx) => postTodaysBirthdays(ctx),
    monthly: (ctx) => sendMonthlyPreview(ctx),
  },
};
