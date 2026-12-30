// The welcome questions (Figma WelcomeScreen3-5). The ids are what
// onboarding_answers_submitted sends to PostHog, so they must stay short codes
// (letters, digits, "-"), never the label text.

export type Question = {
  // Title lines; `gradientFrom` is the character the blue gradient starts at.
  title: { gradientFrom?: number; text: string }[];
  subtitle?: string;
  choices: { id: string; label: string }[];
};

export const AGE_QUESTION: Question = {
  title: [{ gradientFrom: "How old are ".length, text: "How old are you?" }],
  choices: [
    { id: "13-17", label: "13-17" },
    { id: "18-24", label: "18-24" },
    { id: "25-34", label: "25-34" },
    { id: "35-44", label: "35-44" },
    { id: "45-plus", label: "45+" },
  ],
};

export const LOSE_QUESTION: Question = {
  title: [
    { text: "Where do you usually" },
    { gradientFrom: 0, text: "lose them?" },
  ],
  subtitle: "No judgement. we’ve all been there.",
  choices: [
    { id: "starting", label: "The first message" },
    { id: "keeping-alive", label: "The chat goes dry" },
    { id: "overthinking", label: "I overthink everything" },
    { id: "dates", label: "It never becomes a date" },
  ],
};

export const CHANGE_QUESTION: Question = {
  title: [
    { text: "What would texting" },
    { gradientFrom: 0, text: "better change for you?" },
  ],
  subtitle: "Manifesting a little never hurt.",
  choices: [
    { id: "confident", label: "I would feel more confident" },
    { id: "dates", label: "I would actually get more dates" },
    { id: "overthinking", label: "I would stop overthinking every text" },
    { id: "flirt", label: "I would flirt more naturally" },
    { id: "someone-special", label: "I would find someone special" },
  ],
};
