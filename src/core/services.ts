import { getAdmins, isAdmin } from "./auth.js";
import type { CoreServices, Feature, FeatureContext } from "./feature.js";
import { publishHome } from "./home.js";
import { scoped, type KeyValueStore } from "./store.js";

/** Store namespace for core (non-feature) data such as the admin list. */
export const CORE_NAMESPACE = "core";

export function createServices(features: Feature[], root: KeyValueStore): CoreServices {
  const coreStore = scoped(root, CORE_NAMESPACE);
  const services: CoreServices = {
    isAdmin: (userId) => isAdmin(coreStore, userId),
    getAdmins: () => getAdmins(coreStore),
    refreshHome: (client, userId) => publishHome(client, userId, features, root, services),
  };
  return services;
}

export function featureContext(
  feature: Feature,
  root: KeyValueStore,
  services: CoreServices,
): FeatureContext {
  return { ...services, store: scoped(root, feature.id) };
}
