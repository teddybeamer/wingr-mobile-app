# WiNGR Design System

WiNGR is a mobile-first dating conversation assistant with a dark, premium, chat-native interface.

The source of truth is the "Wingr" Figma file (`xw89LamhUSSdkhrTDFuyBQ`). The values in Figma are mirrored in `theme/` (colours, type, spacing, tones). Use the tokens from `theme/` in code, never raw values, and add a token when the design introduces a new one. This file explains the rules behind the tokens.

---

## 1. Brand feel

WiNGR should feel:

- Premium
- Dark
- Minimal
- Sharp
- Mobile-native
- Socially aware
- Slightly playful
- Fast and focused

WiNGR should not feel:

- Like a generic AI chatbot
- Like a SaaS dashboard
- Like a dating coach blog
- Like a childish Gen Z toy
- Overly colourful
- Overly gamified
- Overly animated

---

## 2. Colours (`theme/colors.ts`)

- App background: `colors.background` (`#080808`) on every screen.
- Primary blue: `colors.primaryBlue` (`#1970FD`) for primary buttons, selected states, the recommended reply and key accents. Never swap it for a Tailwind blue.
- Text and surfaces use Tailwind's **neutral** scale (`neutral50` to `neutral950`). The older stone palette is gone.
  - `white` / `neutral50`: titles and active labels (for example the selected tab).
  - `neutral300`: body text and inactive tab labels.
  - `neutral400` / `neutral500`: secondary text, timestamps, metadata.
  - `neutral800` / `neutral900`: card surfaces and borders.
- Accent colours (amber, teal, blue, indigo, red, green) come from Tailwind and are used only through the tone styles, the Vibe Check metrics and error states.
- Fills that Figma draws as raw rgba values (dialog backdrop, card shadow, selected tone row, the Vibe Check border) live in `surfaces`.

Only tokens the app uses are kept in `colors.ts`. Remove a token when its last use goes.

---

## 3. Reply tones (`theme/tones.ts`)

There are three tones. The wire value sent to the backend stays the same; only the label is shown.

| Wire value | Label | Emoji | Accent |
|---|---|---|---|
| `playful` | Playful | 🔥 | amber |
| `casualSmallTalk` | Casual | 😊 | teal |
| `direct` | Bold | 🎯 | blue |

Each tone has a tinted chip, a 1 px card border at 10 % of the tone colour and a soft glow behind the reply card. Only the Bold chip has a border.

---

## 4. Layout (`theme/layout.ts`)

- Figma frames are 360 × 852. Every screen uses a 16 px page gutter (`layout.pageGutter`).
- **Flexbox first.** Never scale the UI by `width / 360`. Type sizes, button heights and touch targets stay the same on every phone; layouts adapt through flex, `aspectRatio`, `maxHeight`, `ScrollView` and safe areas.
- Breakpoints only where flex cannot solve it, mainly for small iPhones: `useBreakpoints()` (`compactWidth` below 360 pt, `compactHeight` below 700 pt).
- Spacing scale: 4, 6, 8, 10, 12, 16, 20 (`spacing.xxs` to `spacing.xxl`).
- Radii: 12, 14, 20 and 30 for pills (`radii`).
- Header height is 60 pt; the screenshot stage uses the 328 × 394 aspect ratio.

### Floating bars

The tab bar and the action bars on Get Replies and Get Openers float above the content at the same height. Always place them with `useFloatingBarBottom()` (`components/FloatingBar.tsx`):

- `display`: the distance from the bottom of the display. It is 4 pt into the home-indicator area, and never less than 16 pt on phones without one.
- `screen`: the same position measured from the bottom of a screen that ends above the home indicator (iOS `SafeAreaView`).

Screens that clip their content (`overflow: hidden`) must keep the floating bar outside the clipped view.

---

## 5. Typography (`theme/typography.ts`)

Two families, registered in `App.tsx`:

- **Clash Display** (`display`, `displayMedium`): headings, button labels, reply text, the loading chat and metric values.
- **Uncut Sans** (`body`, `bodyRegular`, `bodySemibold`, `bodyBold`): body text and labels.

Styles from Figma:

| Token | Family | Size | Weight | Use |
|---|---|---|---|---|
| `h1` | Clash Display | 24 | 600 | Screen titles |
| `h2` | Clash Display | 16 | 700 | Section titles |
| `body` | Uncut Sans Medium | 15 | | Body text |
| `titleSemibold16` | Clash Display | 16 | 600 | Header title, metric values |
| `buttonLabel14` | Clash Display | 14 | 600 | Buttons |
| `replyText`, `chatMessage` | Clash Display | 22 | 600 | Reply cards, loading chat |
| `timestamp` | Clash Display | 12 | 400 | Timestamps |
| `summaryMedium16` | Clash Display Medium | 16 | | Vibe Check summary |
| `metricLabel` | Clash Display Medium | 14 | | Vibe Check metric titles |

Figma line heights are 100 %, so no line height is set unless a design asks for one. Avoid marketing-sized type inside the app.

---

## 6. Navigation

- **Tab bar** (`components/TabBar.tsx`): Home, Openers and Replies. Where Liquid Glass is available it is the native UIKit tab bar (`modules/wingr-tab-bar`); elsewhere a drawn fallback with the same look is used.
  - Labels are 6 pt below the icon.
  - Inactive: Uncut Sans Medium, `neutral300`.
  - Active: Uncut Sans Bold, white.
- **Header** (`ScreenHeader`, `HeaderBackButton`): back button on the left, centred title, optional More button on the right.
- **More sheet** (`HomeMoreSheet`): feedback ("Let us know"), Terms of Service, Privacy Policy, Contact Support, Restore Purchases, Withdraw AI Consent and Delete Account.

---

## 7. Components

Reuse these before building something new:

| Component | Use |
|---|---|
| `ActionButton` | Primary and secondary pill buttons |
| `FloatingBar` | The floating action bar at the bottom of a flow |
| `BottomSheet`, `FloatingSheet` | Sheets (tone picker, More) |
| `DialogModal` | Light popup card over a blurred backdrop (errors, tips, consent) |
| `FittedScreenshot`, `ScreenshotFrame`, `StageColumn` | Showing the chosen screenshot |
| `ScreenshotPreviewModal` | Full-screen screenshot preview |
| `WingrTypingBubble`, `TypingDots` | The loading chat |
| `GlowEllipse` | Tone glow behind reply cards |
| `RevealText`, `FadeInImage` | Entrance animations |
| `components/conversation/*` | Vibe Check, reply cards, The Angle, opener cards |

Cards are dark (`neutral900`), have a 1 px border and rounded corners. Use primary blue only for selected, active or recommended elements. Keep shadows minimal; use surface contrast, borders and spacing instead of glows, except for the tone glow.

---

## 8. Icons

- Solar icons (`@solar-icons/react-native`, Linear set) everywhere. Do not mix icon libraries.
- The tab bar icons are drawn from SVG paths so the native tab bar can render them.
- Icon sizes: 16, 18, 20 and 24 (`iconSizes`).

---

## 9. Motion

Motion should be minimal and functional.

Allowed:

- Screen entrances (Home and the tab bar reveal, the screenshot stage)
- The typing dots and the loading chat
- Button press feedback and haptics
- Copy confirmation

Avoid:

- Confetti
- Bouncy animations
- Gamified motion
- Long transitions that slow the flow

The app should feel fast and calm.

---

## 10. UI copy tone

WiNGR's copy should be:

- Short
- Confident
- Helpful
- Slightly playful
- Non-judgemental

Good examples:

- "All right, let's check the temperature."
- "Want me to suggest a message based on this?"
- "Got you. Based on the vibe, I'd keep it playful — interested, but not over-invested."
- "Dry but recoverable."
- "Don't over-invest."

Avoid:

- "AI has completed your romantic optimization."
- "Maximize your dating conversion."
- "Seduce them with this reply."
- "Your flirting score is insufficient."

---

## 11. Rules when building UI

- Follow the Figma frame; do not invent a new style.
- Use `theme/` tokens; no raw colours, sizes or font names in screens.
- Flex layout, fixed type and touch targets (section 4).
- Place floating bars with `useFloatingBarBottom()`.
- Check new screens in the dev preview (`dev/`) at 320, 375, 390 and 430 pt wide, and on a small iPhone.
- Do not add UX features or fix product gaps unless asked.
