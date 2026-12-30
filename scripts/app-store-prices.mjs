// Shows WiNGR's subscription prices in App Store Connect, next to the price
// Apple considers equal to the proposed one. READ-ONLY: it only sends GET
// requests, so it cannot change anything.
//
// Run it yourself in Terminal:  node scripts/app-store-prices.mjs
//
// The API key stays on this Mac. It is read from its own folder,
// ~/.appstoreconnect/wingr/AuthKey_<KEY ID>.p8, and is never printed or
// saved. The result, prices only, goes to _investigations/pricing/prices.json.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import {
  createToken,
  currentPrices,
  findKey,
  getAll,
  getPrices,
  getSubscriptions,
  plannedPrices,
} from "./app-store-connect.mjs";

const OUTPUT = join(
  dirname(fileURLToPath(import.meta.url)),
  "../_investigations/pricing/prices.json",
);

const HIGHER = ["ZAF", "NAM"];
const LOWER = ["GHA", "NGA", "ZWE", "ZMB", "UGA", "KEN", "TZA", "CMR", "GMB"];
// Shown for comparison only; these prices stay as they are.
const REFERENCE = ["USA", "GBR", "DNK"];
// Proposed prices in US dollars.
const PROPOSED = {
  ONE_WEEK: { higher: 1.99, lower: 1.49 },
  ONE_MONTH: { higher: 5.99, lower: 3.99 },
};

async function main() {
  const { keyId, privateKey } = findKey();
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const issuerId = (await prompt.question("Issuer ID: ")).trim();
  prompt.close();
  const token = createToken({ issuerId, keyId, privateKey });

  const rows = [];
  for (const { attributes, id } of await getSubscriptions(token)) {
    const prices = await getPrices(token, id);
    const current = currentPrices(prices);
    const planned = plannedPrices(prices);
    const proposed = {};
    const target = PROPOSED[attributes.subscriptionPeriod];
    if (target) {
      const usPoints = await getAll(
        token,
        `/v1/subscriptions/${id}/pricePoints?filter[territory]=USA&limit=200`,
      );
      for (const [usd, territories] of [
        [target.higher, HIGHER],
        [target.lower, LOWER],
      ]) {
        const point = usPoints.data.find(
          (item) => Number(item.attributes.customerPrice) === usd,
        );
        if (!point) throw new Error(`Apple has no $${usd} price point.`);
        // Apple's own equivalents, so no exchange rate is guessed here.
        const equal = await getAll(
          token,
          `/v1/subscriptionPricePoints/${point.id}/equalizations?filter[territory]=${territories.join(",")}&include=territory&limit=200`,
        );
        for (const item of equal.data) {
          proposed[item.relationships.territory.data.id] = {
            price: Number(item.attributes.customerPrice),
            proceeds: Number(item.attributes.proceeds),
            usd,
          };
        }
      }
    }
    for (const territory of [...REFERENCE, ...HIGHER, ...LOWER]) {
      const now = current[territory];
      const next = proposed[territory];
      rows.push({
        plan: attributes.productId,
        country: territory,
        currency: now?.currency ?? null,
        now: now?.price ?? null,
        nowProceeds: now?.proceeds ?? null,
        planned: planned[territory]?.price ?? null,
        plannedFrom: planned[territory]?.start ?? null,
        plannedProceeds: planned[territory]?.proceeds ?? null,
        proposedUsd: next?.usd ?? null,
        proposed: next?.price ?? null,
        proposedProceeds: next?.proceeds ?? null,
      });
    }
  }

  console.table(rows);
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${JSON.stringify(rows, null, 2)}\n`);
  console.log(
    "Nothing was changed. Saved to _investigations/pricing/prices.json",
  );
}

main().catch((failure) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
