// Invented chats and profiles, plus photos from the app itself. Never use a real
// person's conversation here.
export type EvalCase = {
  // "none": no conversation in the image; "unreadable": too blurred to read.
  expect: "reply" | "none" | "unreadable";
  image: string;
  language?: "da" | "en";
  opener?: boolean;
};

const chat = (image: string, language: "da" | "en"): EvalCase => ({
  expect: "reply",
  image,
  language,
});
const picture = (image: string, language: "da" | "en" = "en"): EvalCase => ({
  expect: "none",
  image,
  language,
  opener: true,
});

export const CASES: EvalCase[] = [
  chat("chat-01-player-en.png", "en"),
  chat("chat-02-dry-en.png", "en"),
  chat("chat-03-long-en.png", "en"),
  chat("chat-04-last-me-en.png", "en"),
  chat("chat-05-haha-en.png", "en"),
  chat("chat-06-date-en.png", "en"),
  chat("chat-07-serious-en.png", "en"),
  chat("chat-08-flirt-da.png", "da"),
  chat("chat-09-toer-da.png", "da"),
  chat("chat-10-spoergsmaal-da.png", "da"),
  chat("chat-11-beskaaret-en.png", "en"),
  // Added after the prompt work started, so no prompt was tuned on them.
  chat("chat-12-last-me-en.png", "en"),
  chat("chat-13-pizza-en.png", "en"),
  chat("chat-14-kikset-da.png", "da"),
  picture("profil-01-en.png"),
  picture("profil-02-da.png", "da"),
  picture("profil-03-en.png"),
  picture("note-01-en.png"),
  picture("foto-01-story.jpg"),
  picture("foto-02-story.jpg"),
  picture("foto-03-solnedgang.jpg"),
  picture("foto-04-ting.png"),
  { expect: "unreadable", image: "ulaeselig-01.png" },
];
