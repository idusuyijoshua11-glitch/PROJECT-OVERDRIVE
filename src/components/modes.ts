export type GameMode = {
  id: string;
  number: string;
  name: string;
  subtitle: string;
  description: string;
  category: string;
  online: boolean;
  players: string;
  location: string;
  cta: string;
  features: readonly string[];
  rewards: readonly string[];
  unlockLevel?: number;
};

export const MODES = [
  { id: "training", number: "01", name: "TRAINING", subtitle: "MASTER THE MACHINE", category: "DRIVER DEVELOPMENT", online: false, players: "SOLO / AI", location: "TRAINING CIRCUITS", cta: "START SESSION",
    description: "Perfect your driving skills, learn the circuits and challenge AI opponents. Your preparation starts here.",
    features: ["Free driving", "AI opponents", "Driving practice"], rewards: ["Skill XP", "Circuit mastery badges"] },
  { id: "grand-prix", number: "02", name: "GRAND PRIX", subtitle: "RACE FOR GLORY", category: "OFFICIAL CHAMPIONSHIP", online: true, players: "ORGANISED EVENTS", location: "OFFICIAL CIRCUITS", cta: "REGISTER FOR EVENT",
    description: "Enter officially organised championships. Register for upcoming events, qualify for your grid position and compete for the title.",
    features: ["Scheduled events", "Qualifying rounds", "Championship standings"], rewards: ["Championship points", "Trophies", "Exclusive liveries"] },
  { id: "street-duel", number: "03", name: "STREET DUEL", subtitle: "SETTLE IT ON THE STREETS", category: "HEAD-TO-HEAD", online: true, players: "2 DRIVERS", location: "STREET RACE LOCATIONS", cta: "FIND A DUEL",
    description: "One opponent. One race. No excuses. Challenge another real driver and prove who owns the streets.",
    features: ["Direct challenges", "Private duels", "Race records"], rewards: ["Reputation", "Head-to-head record"] },
  { id: "ladder", number: "04", name: "CLIMB THE LADDER", subtitle: "EARN YOUR POSITION", category: "COMPETITIVE RANKED", online: true, players: "RANKED DRIVERS", location: "RANKED RACE CIRCUITS", cta: "FIND RANKED RACE", unlockLevel: 5,
    description: "Start at the bottom and work your way up. Beat real competitors, earn ranking points and fight your way into the elite divisions.",
    features: ["Divisional rankings", "Season rewards", "Global leaderboard"], rewards: ["Ranking points", "Season rewards", "Division badges"] },
  { id: "open-world", number: "05", name: "OPEN WORLD", subtitle: "THE CITY IS YOURS", category: "SHARED WORLD", online: true, players: "LIVE PLAYERS", location: "OVERDRIVE CITY", cta: "ENTER THE CITY",
    description: "Enter the shared OVERDRIVE world. Explore the city, meet other drivers, cruise with friends and create your own racing moments.",
    features: ["Shared multiplayer world", "Free roaming", "Player-organised races"], rewards: ["Free-roam XP", "Social perks"] },
] as const satisfies readonly GameMode[];

export type ModeId = (typeof MODES)[number]["id"];
export const DEFAULT_MODE: ModeId = "grand-prix";
export const isModeId = (v: string | undefined): v is ModeId => MODES.some((m) => m.id === v);

export type EventItem = { id: string; name: string; type: string; startsAt: string };
/** Replace with data from your API; the component accepts an `events` prop. */
export const EVENTS: EventItem[] = [
  { id: "e1", name: "Downtown Grand Prix", type: "CIRCUIT RACE", startsAt: "2026-12-12T18:00:00Z" },
  { id: "e2", name: "Coastal Championship", type: "CHAMPIONSHIP", startsAt: "2026-12-14T20:30:00Z" },
  { id: "e3", name: "Midnight Sprint", type: "SPRINT SERIES", startsAt: "2026-12-18T21:00:00Z" },
];
