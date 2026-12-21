export type GlossaryCategory = 'Tides' | 'Waves and surf' | 'Wind and weather' | 'Sun and moon' | 'Fishing' | 'Safety' | 'Using this app';

export interface GlossaryEntry {
  id: string;
  term: string;
  category: GlossaryCategory;
  /** Other spellings or abbreviations, used by search. */
  aka?: string[];
  text: string;
  /** Ids of related entries. */
  see?: string[];
}

export const GLOSSARY: GlossaryEntry[] = [
  // Tides
  { id: 'tide', term: 'Tide', category: 'Tides', text: 'The regular rise and fall of the sea, driven mostly by the pull of the Moon and, less strongly, the Sun. Most coasts get two high and two low tides a day, about 12 hours 25 minutes apart, so each tide comes roughly 50 minutes later than the day before.', see: ['high-water', 'low-water', 'semidiurnal'] },
  { id: 'high-water', term: 'High water (high tide)', category: 'Tides', aka: ['HW', 'high tide'], text: 'The highest level the sea reaches in one tidal cycle. The beach is at its narrowest.' },
  { id: 'low-water', term: 'Low water (low tide)', category: 'Tides', aka: ['LW', 'low tide'], text: 'The lowest level the sea reaches in one tidal cycle. Rock pools, sandbanks and reefs are uncovered for a while before the water comes back.', see: ['low-water-window'] },
  { id: 'flood', term: 'Flood (rising tide)', category: 'Tides', aka: ['flood tide', 'incoming tide', 'flow'], text: 'The period when the water is rising, from low water to high water. On flat beaches the water can advance across the sand faster than walking pace.', see: ['ebb'] },
  { id: 'ebb', term: 'Ebb (falling tide)', category: 'Tides', aka: ['ebb tide', 'outgoing tide'], text: 'The period when the water is falling, from high water to low water.', see: ['flood'] },
  { id: 'slack', term: 'Slack water', category: 'Tides', aka: ['slack'], text: 'The short time around high or low water when the tide barely moves before turning. Currents are weakest then.' },
  { id: 'range', term: 'Tidal range', category: 'Tides', aka: ['range'], text: 'The height difference between a high tide and the next low tide. A big range means the sea goes out far and comes back fast; a small range means little change.', see: ['spring', 'neap'] },
  { id: 'spring', term: 'Spring tides', category: 'Tides', aka: ['springs'], text: 'The largest tides of the fortnight, a day or two after new moon and full moon, when the Sun and Moon pull in line. Highs are highest and lows are lowest: the best low tides for exploring the shore. Nothing to do with the season.', see: ['neap', 'range'] },
  { id: 'neap', term: 'Neap tides', category: 'Tides', aka: ['neaps'], text: 'The smallest tides of the fortnight, around the first and last quarter moon, when the Sun and Moon pull at right angles. The sea goes out less far.', see: ['spring'] },
  { id: 'semidiurnal', term: 'Semidiurnal tide', category: 'Tides', aka: ['diurnal', 'mixed tide'], text: 'A tide with two highs and two lows of similar size each day, as on most Atlantic coasts. A diurnal tide has one high and one low a day; a mixed tide has two of unequal size, as on the US Pacific coast.' },
  { id: 'rule-of-twelfths', term: 'Rule of twelfths', category: 'Tides', text: 'A rule of thumb for a six-hour tide: the water moves 1/12 of the range in the first hour, 2/12 in the second, 3/12 in the third and fourth, then 2/12 and 1/12. It rises and falls fastest at mid-tide and slowest near high and low water.' },
  { id: 'datum', term: 'Chart datum', category: 'Tides', aka: ['datum', 'CD'], text: 'The zero level that tide heights are measured from. A height of 0.5 m means half a metre above this level, not half a metre of water depth. Different countries use different datums, so compare heights from the same source.', see: ['lat', 'mllw', 'msl'] },
  { id: 'lat', term: 'LAT (Lowest Astronomical Tide)', category: 'Tides', aka: ['LAT', '≈LAT'], text: 'The lowest level the tide can reach under average weather. Most European and Moroccan charts use it as chart datum, so tide heights are rarely below zero. This app shows ≈LAT where it estimates it from a year of model data.', see: ['datum'] },
  { id: 'mllw', term: 'MLLW (Mean Lower Low Water)', category: 'Tides', aka: ['MLLW'], text: 'The US chart datum: the average of the lower of the two daily low tides over 19 years. Because it is an average, the biggest low tides go below zero (negative heights).', see: ['datum'] },
  { id: 'msl', term: 'Mean sea level', category: 'Tides', aka: ['MSL'], text: 'The average height of the sea over a long period, halfway between high and low water on average.' },
  { id: 'astronomical-tide', term: 'Astronomical (predicted) tide', category: 'Tides', aka: ['predicted tide', 'prediction'], text: 'The tide calculated from the movements of the Moon and Sun alone. Tide tables and this app\'s main curve show it. The real sea level also depends on the weather.', see: ['surge', 'observed'] },
  { id: 'observed', term: 'Observed water level', category: 'Tides', aka: ['observed'], text: 'The sea level actually measured by a tide gauge. The difference from the prediction shows how much the weather is pushing the sea up or down.', see: ['surge'] },
  { id: 'surge', term: 'Storm surge (weather effect)', category: 'Tides', aka: ['surge', 'residual', 'setup'], text: 'A rise of the sea above the predicted tide caused by low air pressure and onshore wind; high pressure and offshore wind can lower it. A 10 hPa drop in pressure raises the sea by about 10 cm, and strong winds can add much more.', see: ['pressure'] },
  { id: 'harmonic', term: 'Harmonic analysis', category: 'Tides', aka: ['constituents', 'harmonic constituents'], text: 'How tides are predicted: the tide is split into dozens of regular waves (constituents), each linked to a cycle of the Moon or Sun, such as M2, the main lunar tide every 12 h 25 min. Once their sizes and timings are known for a place, the tide can be predicted years ahead.', see: ['model-estimate'] },
  { id: 'low-water-window', term: 'Low-water window', category: 'Tides', text: 'In this app: the time around a low tide when the water stays in the bottom quarter of its range. It is a practical guide to how long the shore stays uncovered.' },

  // Waves and surf
  { id: 'swell', term: 'Swell', category: 'Waves and surf', text: 'Waves made by distant storms that have travelled across the ocean. Swell is smooth and regular with a long period, and it makes the best surf.', see: ['wind-waves', 'period', 'groundswell'] },
  { id: 'groundswell', term: 'Groundswell and medium swell', category: 'Waves and surf', aka: ['groundswell', 'ground swell', 'medium swell', 'wind chop', 'time between waves'], text: 'Names for waves by the time between them. Under 8 seconds is wind chop: short, messy waves made by local wind. 8 to 11 seconds is a medium swell: regular waves you can ride. 12 seconds and more is groundswell from a distant storm: long gaps between waves and more power in each one. The time between sets of bigger waves is not in the forecast.', see: ['period', 'swell'] },
  { id: 'wind-waves', term: 'Wind waves (wind sea, chop)', category: 'Waves and surf', aka: ['wind sea', 'chop', 'choppy'], text: 'Short, steep, messy waves raised by the local wind. They make the surface bumpy and the surf poor.', see: ['swell'] },
  { id: 'wave-height', term: 'Significant wave height', category: 'Waves and surf', aka: ['Hs', 'wave height'], text: 'The average height of the highest third of the waves, trough to crest. It is what forecasts mean by "wave height". Single waves can be up to twice as high.' },
  { id: 'period', term: 'Wave period', category: 'Waves and surf', aka: ['swell period', 'period'], text: 'The time in seconds between two wave crests passing the same point. Longer periods carry more energy: below 8 s is weak wind chop, 8–11 s is a medium swell, 12 s and above is powerful groundswell that breaks harder and reaches further up the beach.', see: ['swell'] },
  { id: 'wave-direction', term: 'Wave direction', category: 'Waves and surf', text: 'The direction the waves come from, like wind direction. A beach gets the most surf when the swell arrives straight on; swell from the side or behind the coast is blocked by land.' },
  { id: 'offshore', term: 'Offshore wind', category: 'Waves and surf', aka: ['offshore'], text: 'Wind blowing from the land out to sea. It holds the waves up and keeps them smooth, so light offshore wind gives the best surf. It also blows floating objects and swimmers away from the beach.', see: ['onshore', 'cross-shore'] },
  { id: 'onshore', term: 'Onshore wind', category: 'Waves and surf', aka: ['onshore'], text: 'Wind blowing from the sea onto the land. It crumbles the waves and makes the water choppy. Surf is usually poor in strong onshore wind.', see: ['offshore'] },
  { id: 'cross-shore', term: 'Cross-shore wind', category: 'Waves and surf', aka: ['cross-shore', 'cross-offshore', 'cross-onshore'], text: 'Wind blowing along the beach. Cross-offshore (from the land, at an angle) is still good; cross-onshore is closer to onshore and makes it messy.' },
  { id: 'glassy', term: 'Glassy', category: 'Waves and surf', text: 'Almost no wind: the sea surface is smooth like glass. Often early in the morning.' },
  { id: 'set', term: 'Set', category: 'Waves and surf', text: 'A group of larger waves arriving together, with quieter spells (lulls) in between.' },
  { id: 'beach-break', term: 'Beach break, reef break, point break', category: 'Waves and surf', aka: ['beach break', 'reef break', 'point break'], text: 'Where waves break: over sand (beach break, shifting peaks, good for learning), over rock or coral (reef break, steeper and more consistent, shallow) or along a headland (point break, long rides). The same swell surfs very differently at each.' },
  { id: 'facing', term: 'Beach facing', category: 'Waves and surf', aka: ['beach faces', 'orientation'], text: 'The compass direction you look in when you stand on the beach facing the sea. It decides which winds are offshore and which swells reach the beach. This app estimates it from where the waves come from; you can set it yourself.' },

  // Wind and weather
  { id: 'wind-direction', term: 'Wind direction', category: 'Wind and weather', text: 'Always the direction the wind comes from: a westerly (W) wind blows from the west towards the east. The arrows in this app point where the wind blows to.' },
  { id: 'gust', term: 'Gusts', category: 'Wind and weather', aka: ['gust'], text: 'Short bursts of stronger wind, usually 30–50% above the average speed. Gusts above about 50 km/h make walking on exposed rocks and handling boards or rods hard.' },
  { id: 'beaufort', term: 'Beaufort scale', category: 'Wind and weather', aka: ['force'], text: 'Wind strength from 0 (calm) to 12 (hurricane), described by its effect on the sea. Force 4 (20–28 km/h) brings many white horses; force 6 (39–49 km/h) is a strong breeze with large waves forming.' },
  { id: 'knot', term: 'Knot', category: 'Wind and weather', aka: ['kn', 'kt'], text: 'One nautical mile per hour, 1.852 km/h. Sailors and surfers often give wind in knots.' },
  { id: 'pressure', term: 'Air pressure', category: 'Wind and weather', aka: ['hPa', 'barometer', 'millibar', 'mb'], text: 'The weight of the air, in hectopascals (hPa). Around 1013 hPa is average. Falling pressure usually means wind and rain are coming; rising pressure means settling weather. Low pressure also lets the sea rise a little.', see: ['surge'] },
  { id: 'sea-temperature', term: 'Sea surface temperature', category: 'Wind and weather', aka: ['SST', 'water temperature'], text: 'The temperature of the top layer of the sea. Below about 15 °C most people need a wetsuit; it changes slowly over weeks, unlike the air.' },

  // Sun and moon
  { id: 'civil-twilight', term: 'Civil twilight', category: 'Sun and moon', aka: ['dawn', 'dusk', 'first light', 'last light'], text: 'The time just before sunrise and after sunset when the Sun is less than 6° below the horizon and there is still enough light to see outdoors. Dawn is its start in the morning, dusk its end in the evening.' },
  { id: 'moon-phase', term: 'Moon phase', category: 'Sun and moon', aka: ['new moon', 'full moon', 'quarter moon'], text: 'How much of the Moon is lit, in a 29.5-day cycle: new moon (dark), first quarter, full moon, last quarter. New and full moon bring spring tides; quarters bring neaps. The tidal range grows in the days towards full and new moon.', see: ['spring', 'neap', 'moon-shapes'] },
  { id: 'moon-shapes', term: 'Waxing, waning, crescent, gibbous', category: 'Sun and moon', aka: ['waxing', 'waning', 'crescent', 'gibbous', 'waxing gibbous', 'waning crescent'], text: 'Words for the shape of the Moon. Waxing: more of it is lit each night, on the way to full moon. Waning: less each night, on the way to new moon. Crescent: less than half lit, a thin curve. Gibbous: more than half lit but not yet full.', see: ['moon-phase'] },
  { id: 'moonrise', term: 'Moonrise and moonset', category: 'Sun and moon', aka: ['moonrise', 'moonset'], text: 'When the Moon comes up over the horizon and when it goes down. They happen about 50 minutes later each day, so the Moon is often up in daytime. Anglers count about half an hour either side of each as a minor fishing period.', see: ['solunar'] },
  { id: 'uv-index', term: 'UV index', category: 'Wind and weather', aka: ['UV'], text: 'How strong the sun’s burning rays are, from 0 upwards. 3 to 5 is moderate: wear sun cream. 6 to 7 is high, 8 and above very high: cover up and find shade around midday. Water and sand reflect UV, so the beach burns faster.' },
  { id: 'transit', term: 'Moon overhead and underfoot', category: 'Sun and moon', aka: ['transit', 'lunar transit', 'moon overhead', 'moon underfoot'], text: 'The Moon is overhead when it crosses the north–south line in the sky (its highest point), and underfoot 12 hours later on the other side of the Earth. Solunar theory treats both as major feeding times.', see: ['solunar'] },

  // Fishing
  { id: 'solunar', term: 'Solunar theory', category: 'Fishing', aka: ['solunar', 'major period', 'minor period'], text: 'An angling tradition from John Alden Knight (1926): fish and game feed more during major periods (about 2 hours around the Moon overhead or underfoot) and minor periods (about 1 hour around moonrise and moonset), especially near new and full moon. Evidence is mixed; treat it as a guide.', see: ['transit'] },
  { id: 'moving-water', term: 'Moving water', category: 'Fishing', aka: ['tide running', 'current'], text: 'Anglers prefer the hours when the tide flows fastest, usually mid-tide, because current stirs up food and baitfish. Slack water is often quiet.', see: ['slack', 'rule-of-twelfths'] },
  { id: 'golden-hour', term: 'Dawn and dusk feeding', category: 'Fishing', aka: ['golden hour', 'first light'], text: 'Many fish feed most actively in low light around sunrise and sunset, when predators can hunt unseen. It is one of the most reliable fishing rules.' },
  { id: 'flood-fishing', term: 'Fishing the flood', category: 'Fishing', aka: ['early flood'], text: 'The first hours of the rising tide often fish well from the shore: the incoming water covers fresh ground and brings food into gullies and channels.' },

  // Safety
  { id: 'rip', term: 'Rip current', category: 'Safety', aka: ['rip', 'rip tide'], text: 'A narrow, fast current flowing out from the beach through the waves, often in a gap between breaking waves where the water looks calmer and darker. If caught, do not swim against it: float, raise a hand, and swim parallel to the beach to get out of it.' },
  { id: 'cut-off', term: 'Getting cut off by the tide', category: 'Safety', aka: ['cut off', 'stranded'], text: 'On wide beaches, around headlands and on sandbanks, the rising tide can fill gullies behind you before the water reaches your feet. Know when the tide turns and head back before it starts rising.', see: ['flood', 'low-water-window'] },
  { id: 'shore-break', term: 'Shore break', category: 'Safety', text: 'Waves that break right on the sand in shallow water. They can throw people onto the beach with force, especially with a long-period swell.', see: ['period'] },

  // Using this app
  { id: 'model-estimate', term: 'Model estimate', category: 'Using this app', aka: ['harmonic model', 'medium confidence', 'low confidence'], text: 'Where there is no official tide station, the app predicts tides from a global ocean model by harmonic analysis on your phone. Patterns and relative heights are reliable; exact times can be off by up to about an hour, so calibrate once against an official table.', see: ['calibration', 'harmonic'] },
  { id: 'calibration', term: 'Calibration', category: 'Using this app', aka: ['calibrate', 'time offset'], text: 'Shifting every predicted time at a beach by a fixed number of minutes so it matches an official tide table. In Locations, open a beach and enter one official low tide time.' },
  { id: 'rating-low', term: 'Low tide ratings', category: 'Using this app', aka: ['Exceptional', 'Excellent', 'Limited'], text: 'How low a low tide gets compared with every other low in the forecast period, from Exceptional (among the lowest 10%) to Limited (among the highest). It is relative to the period, not a measure of safety.' },
  { id: 'day-rating', term: 'Day ratings (outlook)', category: 'Using this app', aka: ['Great', 'Good', 'Fair', 'Poor'], text: 'The 15-day outlook rates each day by its best low-tide outing: how low the tide gets, how long the water stays low, daylight, and the weather, wind and waves during the outing. Days beyond the wave or weather forecast say what their rating is based on.' },
  { id: 'surf-rating', term: 'Surf ratings', category: 'Using this app', aka: ['Very good', 'Flat', 'Too big'], text: 'Each hour scores 0–10 for your level from wave size, swell period and wind direction relative to the beach. The wave model works offshore at a resolution of several kilometres, so sandbanks, reefs and harbours at your spot can change the real surf.' },
  { id: 'best-session', term: 'Best session', category: 'Using this app', aka: ['session'], text: 'The longest run of daylight hours with the day’s top surf rating, give or take a little. It is when to plan to be in the water, not a promise of good waves.', see: ['surf-rating'] },
  { id: 'fishing-rating', term: 'Fishing ratings', category: 'Using this app', text: 'Each hour scores 0–10 from traditional angling rules: solunar periods, dawn and dusk, how fast the tide is running, new or full moon and the barometer, minus strong gusts, big waves and storms. They describe conditions anglers favour, not where fish are.' },
];

const byId = new Map(GLOSSARY.map((e) => [e.id, e]));
export const glossaryEntry = (id: string) => byId.get(id);

export function searchGlossary(q: string): GlossaryEntry[] {
  const s = q.trim().toLowerCase();
  if (!s) return GLOSSARY;
  const score = (e: GlossaryEntry) => {
    const names = [e.term, ...(e.aka ?? [])].map((x) => x.toLowerCase());
    if (names.some((n) => n === s)) return 0;
    if (names.some((n) => n.startsWith(s))) return 1;
    if (names.some((n) => n.includes(s))) return 2;
    if (e.text.toLowerCase().includes(s)) return 3;
    return 9;
  };
  return GLOSSARY.map((e) => [e, score(e)] as const).filter(([, n]) => n < 9).sort((a, b) => a[1] - b[1]).map(([e]) => e);
}
