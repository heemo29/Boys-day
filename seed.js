export const PARENTS = ["Hayden", "Taylor"];

export const SCREEN_STATUSES = ["held", "partial", "screens"];
export const SCREEN_HELD_CHOICES = ["yes", "partial", "screens"];
export const LESSON_RESULTS = ["nailed", "working", "struggled"];

export const DEFAULT_CHECKLIST = [
  { slot: "7:00–7:30", title: "Wake (Roman potty + milk; Rhys diaper + OJ)" },
  { slot: "8:00–8:30", title: "Breakfast (eggs, homemade sourdough toast/fruit)" },
  { slot: "8:30–11:30", title: "Morning helper job + active enrichment bin" },
  {
    slot: "11:30–12:30",
    title:
      "Rhys nap = Roman's 15–20 min Future-Man preschool block + small-piece play (high-shelf Roman 11:30 box)",
  },
  { slot: "12:30", title: "Lunch + Taylor's neighborhood walk" },
  { slot: "1:30–5:00", title: "WFH juggle + afternoon reset (meeting-only bin if calls overlap)" },
  { slot: "5:00–6:30", title: "Hayden wrestling + dinner" },
  {
    slot: "6:30–bed",
    title: "Wind-down (play, baths, Roman milk / Rhys water, teeth, books)",
  },
];

export const LOG_KINDS = [
  "Wrestling / Physical Play",
  "Helped with Real Task",
  "Outside Time",
  "Books / Reading",
  "Meeting-Only Bin",
  "TV Used",
];

export const IDEA_CATEGORIES = [
  "Future-Man (11:30)",
  "Helper Jobs",
  "Physical / Wrestling",
  "Rhys (1yo) Parallel",
  "Meeting-Only",
];

export const DEFAULT_BINS = [
  {
    name: "Sports & Movement",
    contents: "Foam ball, mini cones, bean bags, tunnel, soft indoor ball. 5 items max.",
    section: "active",
    kind: "enrichment",
  },
  {
    name: "Building & Engineering",
    contents: "Wooden blocks, cardboard ramps, large tracks, chunky connectors. 4–5 items max.",
    section: "active",
    kind: "enrichment",
  },
  {
    name: "Music & Rhythm",
    contents: "Shakers, hand drum, rhythm sticks, scarves, bells. 5 items max.",
    section: "storage",
    kind: "enrichment",
  },
  {
    name: "Art & Making",
    contents: "Chunky crayons, paper, glue stick, playdough, blunt scissors. 5 items max.",
    section: "storage",
    kind: "enrichment",
  },
  {
    name: "Nature & Discovery",
    contents: "Magnifier, collection basket, pinecones, bug viewer, leaf cards. 5 items max.",
    section: "storage",
    kind: "enrichment",
  },
  {
    name: "Roman 11:30 Box",
    contents:
      "Small linking cubes, mini cars, lacing beads, tiny animal figures, small puzzle pieces. Choking hazards. Nap-time only while Rhys sleeps.",
    section: "high-shelf",
    kind: "high-shelf",
  },
  {
    name: "Kinetic Sand Tray",
    contents: "Kinetic sand, scoops, molds, high-sided tray. Overlapping calls only.",
    section: "meeting",
    kind: "meeting",
  },
  {
    name: "Magnetic Tiles",
    contents: "Magnetic tiles and a few figures. Overlapping calls only.",
    section: "meeting",
    kind: "meeting",
  },
  {
    name: "Pour & Scoop Sensory",
    contents: "Dry rice or beans, scoops, cups, high-sided tray. Overlapping calls only.",
    section: "meeting",
    kind: "meeting",
  },
];

export const DEFAULT_IDEAS = [
  {
    category: "Future-Man (11:30)",
    title: "Count the stairs and say each number",
    detail: "Roman climbs or points, speaks the number clearly, and looks at you on 5 and 10.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Kid screwdriver on a practice board",
    detail: "Real safe tool, one screw at a time. Stay with the frustration; finish the last turn.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Sort silverware and name each piece",
    detail: "Spoon, fork, knife. Roman places them, then tells you what he did in a full sentence.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Build a block bridge that holds a car",
    detail: "How things work: test, collapse, rebuild. Praise the retry, not just the finish.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Salt-tray letters, then say the sound",
    detail: "Trace 3 letters. Roman says each sound while looking at you.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Retell one picture book",
    detail: "Read once. Roman tells the story back with eye contact and a beginning, middle, end.",
  },
  {
    category: "Future-Man (11:30)",
    title: "12-piece puzzle without quitting",
    detail: "When a piece fails, he tries a turn or asks for help in words. Grit over speed.",
  },
  {
    category: "Future-Man (11:30)",
    title: "Pour measured cups of dry rice",
    detail: "1 cup, then 2. Count scoops. Wipe spills himself before putting the bin away.",
  },
  {
    category: "Helper Jobs",
    title: "Unload the lower dishwasher rack",
    detail: "Roman hands cups and bowls and puts them away. Real job, not pretend.",
  },
  {
    category: "Helper Jobs",
    title: "Match socks from the clean laundry",
    detail: "Dump a small pile. Roman finds pairs and carries them to the drawer.",
  },
  {
    category: "Helper Jobs",
    title: "Spray bottle + rag on lower cabinets",
    detail: "Water only. Roman sprays and wipes; he finishes the doors he started.",
  },
  {
    category: "Helper Jobs",
    title: "Set napkins and spoons for lunch",
    detail: "Roman counts two of each and places them. Clear ask if he needs help.",
  },
  {
    category: "Physical / Wrestling",
    title: "Couch-cushion wrestling obstacle course",
    detail: "Cushions as islands. Crawl, jump, wrestle, then put every cushion back.",
  },
  {
    category: "Physical / Wrestling",
    title: "Bear crawls down the hallway",
    detail: "Hayden and Roman bear-crawl. Stop on a word, start on a word. Discipline in the body.",
  },
  {
    category: "Physical / Wrestling",
    title: "Pillow mountain climb",
    detail: "Stack, climb, tumble, rebuild. Roman resets the mountain before dinner.",
  },
  {
    category: "Physical / Wrestling",
    title: "Hallway freeze-and-go",
    detail: "Run, freeze, look at Dad, go. Listening and body control.",
  },
  {
    category: "Rhys (1yo) Parallel",
    title: "Stack cups while Roman works",
    detail: "Rhys gets large cups on the floor beside the 11:30 table. Parallel, not shared small pieces.",
  },
  {
    category: "Rhys (1yo) Parallel",
    title: "Carry one cloth to the laundry basket",
    detail: "Safe toddler helper job. One item, one trip, clap, repeat.",
  },
  {
    category: "Rhys (1yo) Parallel",
    title: "Push the laundry basket",
    detail: "Rhys pushes an empty or light basket down the hall while a parent walks with him.",
  },
  {
    category: "Rhys (1yo) Parallel",
    title: "Dump and fill large containers",
    detail: "Big bowls and large blocks only. No 11:30 box pieces on the floor.",
  },
  {
    category: "Rhys (1yo) Parallel",
    title: "Cruise the couch during Roman's lesson",
    detail: "Rhys cruises or toddles the long side while Roman does Future-Man work at the table.",
  },
  {
    category: "Meeting-Only",
    title: "Kinetic sand bakery",
    detail: "Open only while both parents are on calls. Molds, scoops, tray, then stash.",
  },
  {
    category: "Meeting-Only",
    title: "Magnetic tile castle",
    detail: "Tiles stay on the mat during overlapping calls. Stash the bin when calls end.",
  },
  {
    category: "Meeting-Only",
    title: "Scoop-and-pour sensory tray",
    detail: "High-sided tray, scoops only. Sweep after the 2–3 hour call window.",
  },
];

export const ROLLOUT = {
  pilotStart: "2026-12-21",
  pilotEnd: "2026-12-23",
  offStart: "2026-12-24",
  offEnd: "2027-01-03",
  launch: "2027-01-04",
};
