/**
 * Time and randomness for character animation. Signature idles read the shared clock, so they depend on
 * time and skin alone; blink and breathing offsets are drawn the same way for every character.
 * The dev viewer replaces both to take repeatable screenshots.
 */
export const animClock = {
  now: (): number => performance.now() / 1000,
  random: (): number => Math.random(),
};
