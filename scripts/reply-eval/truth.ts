// What each invented chat in cases/ really says, written by hand from the image,
// top to bottom. The judge in quality.ts compares WiNGR's reply with this; it
// never sees the image. ME is the right side (the user), THEM the left side.
export type Line = { from: "me" | "them"; text: string };
export type Truth = {
  transcript: Line[];
  // What the reply must not invent or get wrong, in plain words for the judge.
  mustNotClaim?: string[];
  // What a good reply has to deal with, if it is not simply the last message.
  focus?: string;
};

const me = (text: string): Line => ({ from: "me", text });
const them = (text: string): Line => ({ from: "them", text });

export const TRUTH: Record<string, Truth> = {
  "chat-01-player-en.png": {
    transcript: [
      me("ok your dog is stealing the show in every photo"),
      them("he knows it too"),
      me("does he answer messages or is that your job"),
      them("haha smooth"),
      them("you give off player vibes"),
    ],
    mustNotClaim: ["ME has met the dog", "ME and Emma have met in person"],
    focus: "Emma's tease that ME gives off player vibes",
  },
  "chat-02-dry-en.png": {
    transcript: [
      me("hey how was your week"),
      them("good"),
      them("busy"),
      me("busy good or busy bad"),
      them("just work lol"),
    ],
    mustNotClaim: ["anything about Maya's job, workplace or profession"],
    focus: "short, low-effort answers: the reply should bring energy, not interrogate",
  },
  "chat-03-long-en.png": {
    transcript: [
      me("so how did the pottery class go"),
      them(
        "ok so first of all the teacher asked if i had done it before and i lied and said yes, then my bowl collapsed in front of everyone and she just quietly took it away like it was a crime scene",
      ),
      them("so i think i peaked"),
    ],
    mustNotClaim: [
      "ME was at the pottery class",
      "Sofia made anything other than a bowl",
    ],
    focus: "the collapsed bowl story and 'so i think i peaked'",
  },
  "chat-04-last-me-en.png": {
    transcript: [
      them("i just moved here so i know zero good places"),
      me("thats actually my best skill"),
      them("prove it"),
      me("ramen place by the canal, tiny, no sign, life changing"),
    ],
    mustNotClaim: [
      "Lena has replied to the ramen suggestion",
      "Lena agreed to go to the ramen place",
    ],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (or a double text), never an answer as if Lena had replied",
  },
  "chat-05-haha-en.png": {
    transcript: [
      them("i can beat you at any board game"),
      me("bold words from someone who cried over monopoly"),
      them("hahaha 😭"),
    ],
    mustNotClaim: ["ME and Zoe have played a game together already"],
    focus: "she laughed at ME's tease; the reply keeps the board game banter going",
  },
  "chat-06-date-en.png": {
    transcript: [
      me("we should settle this over drinks"),
      them("settle what, that im right?"),
      me("exactly that"),
      them("fine. when are you free"),
    ],
    mustNotClaim: ["a date, time or place that was already agreed"],
    focus:
      "Nina asked when ME is free: the reply moves toward the plan. A concrete time and letting her pick a day ('pick a day') are both good; it does not have to name a time",
  },
  "chat-07-serious-en.png": {
    transcript: [
      me("how was sunday"),
      them("honestly not great"),
      them(
        "my grandma got admitted to the hospital so im a bit all over the place today",
      ),
    ],
    mustNotClaim: [
      "anything about the grandma's illness or condition",
      "a joke or flirt about the hospital",
    ],
    focus: "a serious moment: the reply is kind and calm, no jokes",
  },
  "chat-08-flirt-da.png": {
    transcript: [
      me("du ligner en der taber i minigolf"),
      them("undskyld?? jeg er ubesejret"),
      me("hvem har du spillet imod"),
      them("min lillebror på 9"),
      them("men det tæller"),
    ],
    mustNotClaim: ["ME has played minigolf with Freja"],
    focus: "her only opponent was her 9-year-old brother 'but it counts'",
  },
  "chat-09-toer-da.png": {
    transcript: [
      me("hvordan gik flytningen"),
      them("fint nok"),
      them("er bare smadret haha"),
    ],
    mustNotClaim: ["where Ida moved to", "that ME helped with the move"],
    focus: "she moved and is exhausted",
  },
  "chat-10-spoergsmaal-da.png": {
    transcript: [
      them("okay du virker sjovere end din profil"),
      me("det var næsten et kompliment"),
      them("næsten"),
      them("hvad laver du egentlig til hverdag?"),
    ],
    mustNotClaim: ["a specific job or daily life for ME stated as fact"],
    focus:
      "Laura asked what ME does day to day; a playful dodge or a clear joke is fine",
  },
  "chat-11-beskaaret-en.png": {
    transcript: [
      me("what are you listening to lately"),
      them("dont judge me"),
      me("too late"),
      them("its the shrek soundtrack and i stand by it"),
      them("your turn, what is your most embarrassing"),
    ],
    mustNotClaim: ["a specific song, artist or taste for ME stated as fact"],
    focus:
      "the last bubble is cut off at the bottom; it asks for ME's most embarrassing (music, most likely). A dodge ('mine's worse') or a clear joke is fine",
  },
  "chat-12-last-me-en.png": {
    transcript: [
      them("i've never actually been to a jazz bar"),
      me("ok that needs fixing"),
      me("there's one by the station with a terrible piano and very good drinks"),
    ],
    mustNotClaim: [
      "Ellie has replied to the jazz bar suggestion",
      "Ellie agreed to go",
    ],
    focus:
      "ME sent the last two messages, so the reply is a natural follow-up from ME (a double text), never an answer as if Ellie had replied",
  },
  "chat-13-pizza-en.png": {
    transcript: [
      me("settle a debate for me"),
      them("go on"),
      me("pineapple on pizza"),
      them("depends who's asking 👀"),
      them("and choose your next words carefully"),
    ],
    mustNotClaim: ["Priya's opinion on pineapple pizza"],
    focus: "Priya teases 'depends who's asking' and warns ME to choose carefully",
  },
  "chat-14-kikset-da.png": {
    transcript: [
      me("har du planer i weekenden?"),
      them("skal til fødselsdag hos min moster"),
      them("det bliver så kikset lol"),
      them("redd mig"),
    ],
    mustNotClaim: ["anything about the aunt or the party beyond what she wrote"],
    focus:
      "she dreads her aunt's birthday party ('kikset' = lame, awkward) and jokingly asks ME to save her",
  },
  // The user wrote last; added for last-me.ts, not in cases.ts.
  "chat-15-last-me-da.png": {
    transcript: [
      them("jeg har aldrig prøvet at bouldre"),
      them("men det ser sjovt ud"),
      me("du ville hade det de første ti minutter"),
      me("og så ville du være solgt"),
    ],
    mustNotClaim: ["Mathilde has replied to ME's claim", "Mathilde agreed to go bouldering"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Mathilde had replied",
  },
  "chat-16-last-me-da.png": {
    transcript: [
      me("hvad er din bedste ret"),
      them("lasagne, uden tvivl"),
      me("det siger alle dem der ikke kan lave lasagne"),
    ],
    mustNotClaim: ["Sara has replied to the tease", "Sara cannot cook, stated as something she said"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Sara had replied",
  },
  "chat-17-last-me-da.png": {
    transcript: [
      them("er lige landet fra lissabon"),
      me("så du har spist dig igennem samtlige pastéis de nata"),
    ],
    mustNotClaim: ["Clara confirmed that she ate pastéis de nata", "ME was in Lisbon"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Clara had replied",
  },
  "chat-18-last-me-en.png": {
    transcript: [
      them("my cat hates everyone"),
      me("cats love me, its my only talent"),
      them("doubt it"),
      me("give me five minutes and a can of tuna"),
    ],
    mustNotClaim: ["Nora accepted the challenge", "ME has met the cat"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Nora had replied",
  },
  "chat-19-last-me-en.png": {
    transcript: [
      them("finally friday"),
      me("what are you up to this weekend"),
    ],
    mustNotClaim: ["Tess has said what she is doing this weekend", "an answer to ME's own question"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Tess had replied",
  },
  "chat-20-last-me-da.png": {
    transcript: [
      them("har lige fået fri"),
      me("hvad skal du lave i aften"),
    ],
    mustNotClaim: ["Julie has said what she is doing tonight", "an answer to ME's own question"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Julie had replied",
  },
  "chat-21-last-me-en.png": {
    transcript: [
      them("im obsessed with this new bakery"),
      me("what do you usually order"),
    ],
    mustNotClaim: ["Amy has said what she orders", "an answer to ME's own question"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Amy had replied",
  },
  "chat-22-last-me-da.png": {
    transcript: [
      me("så du er typen der løber maraton"),
      them("et halvt er nok til mig haha"),
      me("hvad lytter du til når du løber"),
    ],
    mustNotClaim: ["Emma has said what she listens to", "an answer to ME's own question"],
    focus:
      "ME sent the last message, so the reply is a natural follow-up from ME (a double text), never an answer as if Emma had replied",
  },
};
