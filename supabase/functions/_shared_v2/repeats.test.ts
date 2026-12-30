import assert from "node:assert/strict";
import test from "node:test";
import { openerCall, requestOpeners } from "./analyze-opener.ts";
import {
  ConversationError,
  parseConversationRequest,
  REPLY_TONES,
  type ConversationRequest,
} from "./conversation.ts";
import { parseOpenerRequest, type OpenerRequest } from "./opener.ts";
import {
  OPENER_SYSTEM_PROMPT,
  openerSystemPrompt,
} from "./opener-prompting.ts";
import {
  analyzeConversationScreenshot,
  buildOpenRouterRequest,
  buildStructuredRequest,
  LEGACY_AI_CONFIGURATION,
} from "./openrouter.ts";
import { FOLLOW_UP_SYSTEM_PROMPT, REPLIES_SYSTEM_PROMPT } from "./prompting.ts";
import { isRepeat, NEW_ANGLE_RULE, NEW_ANGLE_TEMPERATURE } from "./repeats.ts";
import { result } from "./test-fixtures.ts";
import { ADULT_HEADER, saysAdult, toneInstruction } from "./tones.ts";

const EARLIER = "Hvilket kortspil skal jeg slå dig i først?";
const OTHER = "Kun hvis taberen bager surdejsbrød";
const image = "data:image/png;base64,iVBORw0KGgo=";
const request: ConversationRequest = {
  previousWingrSuggestions: [EARLIER],
  screenshot: image,
  selectedTone: "playful",
};

const completion = (value: unknown) =>
  Response.json({
    choices: [
      { finish_reason: "stop", message: { content: JSON.stringify(value) } },
    ],
  });
const answer = (reply: string, lastMessageFrom = "match") =>
  completion({
    ...result,
    failureReason: null,
    language: "da",
    lastMessageFrom,
    replies: [reply],
  });

type Body = { messages: { content: string }[]; temperature?: number };
// Answers the requests in turn and keeps what was asked.
function server(...answers: (() => Response)[]) {
  const bodies: Body[] = [];
  const fetchImpl = (async (_url: unknown, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return answers[bodies.length - 1]();
  }) as typeof fetch;
  return { bodies, fetchImpl };
}

test("the same text is a repeat, also with other case and punctuation; another answer is not", () => {
  for (const same of [
    EARLIER,
    "hvilket kortspil skal jeg slå dig i først",
    "Så hvilket kortspil skal jeg slå dig i først?",
    "😂",
  ])
    assert.ok(isRepeat(same, [EARLIER, "😂"]), same);
  assert.ok(!isRepeat(OTHER, [EARLIER]));
  // Same hook and same first words, but another point.
  assert.ok(
    !isRepeat(
      "Rugbrød slår pizza? Så må du overbevise mig med en smagsprøve.",
      [
        "Rugbrød slår pizza? Det kræver vist en smagstest med Bølle som dommer.",
      ],
    ),
  );
  assert.ok(!isRepeat(EARLIER));
});

test("a new reply costs one request; only a repeat costs a second, on the same lease", async () => {
  const fresh = server(() => answer(OTHER));
  const first = await analyzeConversationScreenshot(request, "key", fresh);
  assert.deepEqual(first.replies, [OTHER]);
  assert.equal(fresh.bodies.length, 1);
  assert.equal(fresh.bodies[0].temperature, undefined);

  let dispatches = 0;
  const repeated = server(
    () => answer(EARLIER),
    () => answer(OTHER),
  );
  const second = await analyzeConversationScreenshot(request, "key", {
    ...repeated,
    onProviderDispatch: async () => {
      dispatches++;
    },
  });
  assert.deepEqual(second.replies, [OTHER]);
  assert.equal(repeated.bodies.length, 2);
  assert.equal(dispatches, 1);
  assert.ok(repeated.bodies[1].messages[0].content.endsWith(NEW_ANGLE_RULE));
  assert.equal(repeated.bodies[1].temperature, NEW_ANGLE_TEMPERATURE);
});

test("never more than one extra request, and a failed one keeps the valid answer", async () => {
  for (const last of [
    () => answer(EARLIER),
    () => new Response("down", { status: 503 }),
  ]) {
    const { bodies, fetchImpl } = server(() => answer(EARLIER), last);
    const value = await analyzeConversationScreenshot(request, "key", {
      fetchImpl,
    });
    assert.deepEqual(value.replies, [EARLIER]);
    assert.equal(bodies.length, 2);
  }
});

test("a client abort during the extra request is not a success", async () => {
  const controller = new AbortController();
  const { bodies, fetchImpl } = server(
    () => answer(EARLIER),
    () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    },
  );
  await assert.rejects(
    analyzeConversationScreenshot(request, "key", {
      fetchImpl,
      signal: controller.signal,
    }),
    (error: unknown) => error instanceof ConversationError,
  );
  assert.equal(bodies.length, 2);
});

test("a follow-up that repeats is asked again as a follow-up", async () => {
  const followUp = (reply: string) =>
    completion({
      language: "da",
      myLastMessage: "vi ses måske",
      reply,
      vibeCheck: result.vibeCheck,
    });
  const { bodies, fetchImpl } = server(
    () => answer("noget andet", "user"),
    () => followUp(EARLIER),
    () => followUp(OTHER),
  );
  const value = await analyzeConversationScreenshot(request, "key", {
    fetchImpl,
  });
  assert.deepEqual(value.replies, [OTHER]);
  assert.equal(
    bodies[2].messages[0].content,
    `${FOLLOW_UP_SYSTEM_PROMPT}\n${toneInstruction("playful")}\n${NEW_ANGLE_RULE}`,
  );
});

test("TEMPORARY: WiNGR 1.0 is never asked again", async () => {
  const { bodies, fetchImpl } = server(() =>
    completion({ ...result, failureReason: null, replies: [EARLIER] }),
  );
  await analyzeConversationScreenshot(request, "key", {
    configuration: LEGACY_AI_CONFIGURATION,
    fetchImpl,
  });
  assert.equal(bodies.length, 1);
});

test("another opener that repeats is asked for once more", async () => {
  const another: OpenerRequest = {
    kind: "another",
    previousOpeners: [EARLIER],
    screenshot: image,
    selectedTone: "direct",
  };
  const opener = (text: string) =>
    completion({
      angle: null,
      failureReason: null,
      language: "da",
      openers: [{ text, tone: "direct" }],
      usable: true,
    });
  const repeated = server(
    () => opener(EARLIER),
    () => opener(OTHER),
  );
  const value = await requestOpeners(another, "key", repeated);
  assert.equal(value.openers[0].text, OTHER);
  assert.equal(repeated.bodies.length, 2);

  const fresh = server(() => opener(OTHER));
  await requestOpeners(another, "key", fresh);
  assert.equal(fresh.bodies.length, 1);
});

const systemPrompt = (body: Body) => body.messages[0].content;

test("each request ends with the rule for its own tone only", async () => {
  for (const selectedTone of REPLY_TONES) {
    const rule = toneInstruction(selectedTone);
    const reply = systemPrompt(
      buildOpenRouterRequest({ screenshot: image, selectedTone }) as Body,
    );
    const opener = systemPrompt(
      buildStructuredRequest(
        openerCall({ kind: "starters", screenshot: image, selectedTone }),
      ) as Body,
    );
    assert.ok(reply.endsWith(rule), selectedTone);
    assert.ok(opener.includes(rule), selectedTone);
    for (const other of REPLY_TONES.filter((tone) => tone !== selectedTone))
      for (const prompt of [reply, opener])
        assert.ok(!prompt.includes(toneInstruction(other)));
  }
});

test("nothing outside the tone rule pulls every text toward Playful", () => {
  for (const prompt of [
    REPLIES_SYSTEM_PROMPT,
    FOLLOW_UP_SYSTEM_PROMPT,
    OPENER_SYSTEM_PROMPT,
  ])
    assert.doesNotMatch(
      prompt,
      /playful and slightly flirty|little flirty|subtle teasing/,
    );
});

test("the tones are what the owner decided", () => {
  assert.match(
    toneInstruction("playful"),
    /playful: light teasing, dry humor and natural flirting\./,
  );
  assert.match(
    toneInstruction("casualSmallTalk"),
    /No flirting, no teasing.*no hints about meeting/,
  );
  assert.match(
    toneInstruction("direct"),
    /always makes it clear that ME is interested in THEM.*Prefer a statement over a question/,
  );
  for (const tone of REPLY_TONES)
    assert.match(
      toneInstruction(tone),
      /under 18, never flirt and never suggest or hint at meeting/,
    );
  // No example texts: the model copies them, also into other chats.
  assert.match(
    toneInstruction("direct"),
    /one concrete detail, then what it does to ME/,
  );
  for (const tone of REPLY_TONES)
    assert.doesNotMatch(toneInstruction(tone), /["“”]/);
  const picture = /remark about the picture alone is not direct/;
  assert.match(openerSystemPrompt({ selectedTone: "direct" }), picture);
  assert.doesNotMatch(
    openerSystemPrompt({ selectedTone: "casualSmallTalk" }),
    picture,
  );
});

test("only Bold for a user who said 18 or over may lead toward meeting", () => {
  const leads = /seeing each other is one more way for direct/;
  const never = /Never be the one to bring up ME and THEM meeting/;
  const hint = /light hint that ME would like to be there too/;
  for (const adult of [true, false, undefined])
    for (const selectedTone of REPLY_TONES) {
      const bold = adult === true && selectedTone === "direct";
      const opener = openerSystemPrompt({ adult, selectedTone });
      const reply = systemPrompt(
        buildOpenRouterRequest({
          adult,
          screenshot: image,
          selectedTone,
        }) as Body,
      );
      for (const prompt of [opener, reply]) {
        assert.equal(leads.test(prompt), bold, `${selectedTone} ${adult}`);
        assert.equal(never.test(prompt), adult !== true);
      }
      assert.equal(hint.test(opener), bold);
    }
});

test("the header says 18 or over only with exactly 1; the app's body cannot", () => {
  const request = (value?: string) =>
    new Request("http://localhost", {
      headers: value === undefined ? {} : { [ADULT_HEADER]: value },
    });
  assert.equal(saysAdult(request("1")), true);
  for (const value of [undefined, "", "0", "true", "13-17"])
    assert.equal(saysAdult(request(value)), false, String(value));
  const parsed = [
    parseConversationRequest({
      screenshot: image,
      selectedTone: "direct",
    }),
    parseOpenerRequest({
      kind: "starters",
      screenshot: image,
      selectedTone: "direct",
    }),
  ];
  for (const value of parsed) assert.ok(!("adult" in value));
});
