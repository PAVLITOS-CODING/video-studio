// Provider registry. A provider is any object with the interface of fal.mjs:
//   ready() uploadFile(file) submit({endpoint,input}) status(job) result(job) cancel(job) billing(ids,since) balance() download(url,dest)
// Adding Higgsfield, Replicate or a model vendor's own API = one new file here + catalog entries with "provider": "<id>".
// The engine, pricing, budgets, UI and Director never import a provider directly.
import { fal } from "./fal.mjs";
import { mock } from "./mock.mjs";

const PROVIDERS = { fal, mock };

export function getProvider(id) {
  const p = PROVIDERS[id];
  if (!p) throw new Error(`Unknown provider "${id}".`);
  return p;
}

export const listProviders = () => Object.values(PROVIDERS).map((p) => ({ id: p.id, label: p.label, real: p.real, ...p.ready() }));
