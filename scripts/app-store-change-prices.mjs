// Lowers WiNGR's subscription prices in 11 African countries, and nowhere else.
// Prices agreed 2026-12-29. Run it by double-clicking "Skift WiNGR-priser.command".
//
// Nothing is changed until JA is typed. Before that it checks that every price
// is still what it was when the list was agreed, that the new price is lower,
// and that Apple has exactly that price point; otherwise it stops. The change
// starts two days later, so it can be cancelled in App Store Connect until then.
import { createInterface } from "node:readline/promises";
import {
  API,
  createToken,
  currentPrices,
  findKey,
  getAll,
  getPrices,
  getSubscriptions,
} from "./app-store-connect.mjs";

// [country, currency, monthly now, monthly new, weekly now, weekly new]
const CHANGES = [
  ["ZAF", "ZAR", 199.99, 99.99, 99.99, 39.99],
  ["NAM", "USD", 9.99, 5.99, 4.99, 1.99],
  ["GHA", "USD", 11.99, 3.99, 5.99, 1.49],
  ["ZWE", "USD", 11.99, 3.99, 5.99, 1.49],
  ["ZMB", "USD", 11.99, 3.99, 5.99, 1.49],
  ["UGA", "USD", 11.99, 3.99, 5.99, 1.49],
  ["KEN", "USD", 11.99, 3.99, 5.99, 1.49],
  ["CMR", "USD", 11.99, 3.99, 5.99, 1.49],
  ["GMB", "USD", 9.99, 3.99, 4.99, 1.49],
  ["NGA", "NGN", 14900, 6900, 7900, 2500],
  ["TZA", "TZS", 29900, 11900, 14900, 3900],
].flatMap(([territory, currency, monthNow, monthNew, weekNow, weekNew]) => [
  {
    currency,
    from: monthNow,
    plan: "wingr_pro_monthly",
    territory,
    to: monthNew,
  },
  {
    currency,
    from: weekNow,
    plan: "wingr_pro_weekly",
    territory,
    to: weekNew,
  },
]);

const START_IN_DAYS = 2;

function startDate() {
  return new Date(Date.now() + START_IN_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

const isScheduled = (prices, change) =>
  prices.some(
    (price) =>
      price.territory === change.territory &&
      price.start > new Date().toISOString().slice(0, 10) &&
      price.price === change.to,
  );

// Checks everything first, so a problem in one country stops all of them.
async function plan(token, subscriptions) {
  const steps = [];
  const problems = [];
  const today = new Date().toISOString().slice(0, 10);
  for (const [productId, id] of subscriptions) {
    const prices = await getPrices(token, id);
    const current = currentPrices(prices);
    for (const change of CHANGES.filter(({ plan }) => plan === productId)) {
      const name = `${change.plan} ${change.territory}`;
      const now = current[change.territory];
      if (now?.price === change.to || isScheduled(prices, change)) continue;
      if (now?.price !== change.from || now.currency !== change.currency) {
        problems.push(
          `${name}: ventede ${change.from} ${change.currency}, fandt ${now?.price} ${now?.currency}`,
        );
        continue;
      }
      if (change.to >= change.from) {
        problems.push(`${name}: den nye pris er ikke lavere`);
        continue;
      }
      if (
        prices.some(
          ({ start, territory }) =>
            territory === change.territory && start > today,
        )
      ) {
        problems.push(`${name}: en anden prisændring er allerede planlagt`);
        continue;
      }
      const points = await getAll(
        token,
        `/v1/subscriptions/${id}/pricePoints?filter[territory]=${change.territory}&limit=200`,
      );
      const point = points.data.find(
        ({ attributes }) => Number(attributes.customerPrice) === change.to,
      );
      if (!point) {
        const near = points.data
          .map(({ attributes }) => Number(attributes.customerPrice))
          .sort((a, b) => Math.abs(a - change.to) - Math.abs(b - change.to))
          .slice(0, 4);
        problems.push(
          `${name}: Apple har ikke prisen ${change.to}. Nærmeste: ${near.join(", ")}`,
        );
        continue;
      }
      steps.push({
        ...change,
        pointId: point.id,
        proceeds: Number(point.attributes.proceeds),
        subscriptionId: id,
      });
    }
  }
  return { problems, steps };
}

async function schedule(token, step, start) {
  const response = await fetch(`${API}/v1/subscriptionPrices`, {
    body: JSON.stringify({
      data: {
        attributes: { preserveCurrentPrice: false, startDate: start },
        relationships: {
          subscription: {
            data: { id: step.subscriptionId, type: "subscriptions" },
          },
          subscriptionPricePoint: {
            data: { id: step.pointId, type: "subscriptionPricePoints" },
          },
        },
        type: "subscriptionPrices",
      },
    }),
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    method: "POST",
  });
  if (response.ok) return;
  const body = await response.json().catch(() => ({}));
  throw new Error(
    `Apple answered ${response.status}. ${body.errors?.[0]?.detail ?? ""}`,
  );
}

async function main() {
  const key = findKey();
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const issuerId = (await prompt.question("Issuer ID: ")).trim();
    const newToken = () => createToken({ issuerId, ...key });
    const wanted = new Set(CHANGES.map(({ plan }) => plan));
    const subscriptions = (await getSubscriptions(newToken()))
      .map(({ attributes, id }) => [attributes.productId, id])
      .filter(([productId]) => wanted.has(productId));
    if (subscriptions.length !== wanted.size)
      throw new Error("Fandt ikke både uge- og månedsplanen.");

    console.log("Tjekker alle priser. Det tager et øjeblik ...");
    const { problems, steps } = await plan(newToken(), subscriptions);
    if (problems.length) {
      console.log(`\n${problems.join("\n")}`);
      throw new Error("Noget passer ikke med listen. Intet er ændret.");
    }
    if (!steps.length) {
      console.log("Alle priserne er allerede sat eller planlagt.");
      return;
    }

    const start = startDate();
    console.table(
      steps.map(({ currency, from, plan, proceeds, territory, to }) => ({
        plan: plan.replace("wingr_pro_", ""),
        land: territory,
        valuta: currency,
        nu: from,
        ny: to,
        "I får": proceeds,
      })),
    );
    console.log(
      `${steps.length} priser ændres fra ${start}. Andre lande røres ikke.`,
    );
    const answer = await prompt.question(
      "Skriv JA for at planlægge ændringerne, eller tryk Enter for at stoppe: ",
    );
    if (answer.trim() !== "JA") {
      console.log("Stoppet. Intet er ændret.");
      return;
    }

    // One at a time and never repeated: the first error stops the rest.
    const token = newToken();
    let done = 0;
    try {
      for (const step of steps) {
        await schedule(token, step, start);
        done += 1;
        console.log(`✓ ${step.plan} ${step.territory}: ${step.to}`);
      }
    } catch (failure) {
      throw new Error(
        `${done} af ${steps.length} er planlagt, så stoppede den. ${failure.message}`,
      );
    }

    let confirmed = 0;
    for (const [productId, id] of subscriptions) {
      const prices = await getPrices(token, id);
      confirmed += steps.filter(
        (step) => step.plan === productId && isScheduled(prices, step),
      ).length;
    }
    console.log(
      `\nApple bekræfter ${confirmed} af ${steps.length} ændringer. De gælder fra ${start}.`,
    );
  } finally {
    prompt.close();
  }
}

main().catch((failure) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
