// Shared by the two App Store Connect price scripts. The API key stays on this
// Mac: it is read from ~/.appstoreconnect/wingr/AuthKey_<KEY ID>.p8 and is never
// printed or saved.
import { createPrivateKey, sign } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const API = "https://api.appstoreconnect.apple.com";
const BUNDLE_ID = "com.perkristian.wingrmobileapp";
const KEY_FOLDER = join(homedir(), ".appstoreconnect", "wingr");

export function findKey() {
  let files = [];
  try {
    files = readdirSync(KEY_FOLDER).filter((name) =>
      /^AuthKey_[A-Z0-9]+\.p8$/.test(name),
    );
  } catch {
    // Handled below: no folder means no key.
  }
  if (files.length !== 1)
    throw new Error(
      `Expected exactly one AuthKey_….p8 file in ${KEY_FOLDER}, found ${files.length}.`,
    );
  return {
    keyId: files[0].slice("AuthKey_".length, -".p8".length),
    privateKey: createPrivateKey(readFileSync(join(KEY_FOLDER, files[0]))),
  };
}

export function createToken({ issuerId, keyId, privateKey }) {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: "ES256", kid: keyId, typ: "JWT" })}.${encode({
    aud: "appstoreconnect-v1",
    exp: now + 600,
    iat: now,
    iss: issuerId,
  })}`;
  const signature = sign("sha256", Buffer.from(body), {
    dsaEncoding: "ieee-p1363",
    key: privateKey,
  });
  return `${body}.${signature.toString("base64url")}`;
}

export async function getAll(token, path) {
  const data = [];
  const included = [];
  let url = `${API}${path}`;
  while (url) {
    if (new URL(url).origin !== API) throw new Error("Unexpected address.");
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${token}` },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = body.errors?.[0]?.detail ?? body.errors?.[0]?.title ?? "";
      throw new Error(`Apple answered ${response.status}. ${detail}`);
    }
    data.push(...[body.data].flat());
    included.push(...(body.included ?? []));
    url = body.links?.next;
  }
  return { data, included };
}

export async function getSubscriptions(token) {
  const apps = await getAll(token, `/v1/apps?filter[bundleId]=${BUNDLE_ID}`);
  const app = apps.data.find((item) => item.attributes.bundleId === BUNDLE_ID);
  if (!app) throw new Error(`No app with bundle ID ${BUNDLE_ID}.`);
  const groups = await getAll(token, `/v1/apps/${app.id}/subscriptionGroups`);
  const subscriptions = [];
  for (const group of groups.data) {
    const { data } = await getAll(
      token,
      `/v1/subscriptionGroups/${group.id}/subscriptions`,
    );
    subscriptions.push(...data);
  }
  return subscriptions;
}

// Every price of a subscription that is not kept for older subscribers.
export async function getPrices(token, subscriptionId) {
  const { data, included } = await getAll(
    token,
    `/v1/subscriptions/${subscriptionId}/prices?include=subscriptionPricePoint,territory&limit=200`,
  );
  const lookup = new Map(
    included.map((item) => [`${item.type}:${item.id}`, item]),
  );
  return data
    .filter((price) => !price.attributes?.preserved)
    .map((price) => {
      const territory = price.relationships.territory.data.id;
      const point = lookup.get(
        `subscriptionPricePoints:${price.relationships.subscriptionPricePoint.data.id}`,
      );
      return {
        currency: lookup.get(`territories:${territory}`)?.attributes.currency,
        price: Number(point.attributes.customerPrice),
        proceeds: Number(point.attributes.proceeds),
        start: price.attributes?.startDate ?? "",
        territory,
      };
    });
}

// The next price that has been scheduled but has not started, per territory.
export function plannedPrices(prices) {
  const today = new Date().toISOString().slice(0, 10);
  const result = {};
  for (const price of prices) {
    if (price.start <= today) continue;
    if (result[price.territory]?.start <= price.start) continue;
    result[price.territory] = price;
  }
  return result;
}

// The price in force today per territory: the latest one that has started.
export function currentPrices(prices) {
  const today = new Date().toISOString().slice(0, 10);
  const result = {};
  for (const price of prices) {
    if (price.start > today) continue;
    if (result[price.territory]?.start >= price.start) continue;
    result[price.territory] = price;
  }
  return result;
}
