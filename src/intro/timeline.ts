/** All times in seconds. `lights`, `launch`, `impact`, `rating`, `end` are measured from the start of the race scene. */
export const T = {
  logoHold: 2.8, // RedMagic logo, static on black
  gap: 0.4, // black between the two scenes
  lights: [0.3, 0.7, 1.1, 1.5, 1.9] as readonly number[],
  launch: 2.5, // lights out, car launches
  impact: 4.4, // flash, shake, sparks, Overdrive logo slams in
  rating: 8.6, // 18+ card
  end: 10.6, // onComplete fires
} as const;
