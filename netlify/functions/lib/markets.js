// Magpie markets and their published city lists.
// The 11 founding markets (US metros) come from the Service schema
// (areaServed) published on magpielocal.com/cities.html and
// magpielocal.com/businesses.html (2026-10-17). On 2026-10-18 Jeff made
// Magpie universal: 12 more US cities plus London, Manchester, and
// Dubai (a core market) were added as single-city markets, and later
// the same day 13 more core markets from Bella Hausen's focus list:
// Abu Dhabi, Riyadh, Doha, Astana, Bishkek, Sydney, Melbourne, Perth,
// Auckland, Singapore, Hong Kong, Beijing, and Shanghai. Every
// market carries a country; the sign-up picker groups by country.
// On 2026-10-23 Jeff reset the roster to 37 public cities and
// renamed the Hampton Roads market to Virginia Beach (its anchor
// city); coverage did NOT shrink: the Virginia Beach market still
// covers the full Hampton Roads metro city list below, and stored
// records carrying the legacy name "Hampton Roads" are normalized
// to "Virginia Beach" by normalizeMarketName wherever markets are
// matched, counted or displayed. New markets added the same day:
// Philadelphia, Pittsburgh, Cincinnati, Columbus, New Orleans,
// Orlando, Houston, San Antonio, Las Vegas, Detroit, San Juan,
// Paris, Barcelona, Lisbon, Toronto, Montreal. Removed the same
// day: Charlottesville, Roanoke, Greensboro, Wilmington, Miami,
// Abu Dhabi, Riyadh, Doha, Astana, Bishkek, Sydney, Melbourne,
// Perth, Auckland, Singapore, Hong Kong, Beijing, Shanghai.
// A creator's "local audience" is measured against the city list of
// their market. Do not edit these lists without updating the website.
// Build -52 (Jeff, 2026-10-30): the markets added after the founding
// seven (Nashville onward) shipped with a namesake-only city list,
// so a sign-up typing a metro town (Clarksville for Nashville) fell
// into the "Not listed yet" pool even though the town sits inside
// the market's area. Jeff's ruling: at sign-up, people go in the
// correct market regardless of the city they typed - if the city
// sits in a market's area, they ARE that market. Every market now
// carries its genuine metro-area city list (real commutable towns
// only), and the typed-city resolver below files against them.
// Dubai is the one short list by geography: a city-emirate whose
// metro is the Dubai-Sharjah-Ajman corridor. Town names that
// genuinely belong to two metros (Columbia MD/TN, Bellevue WA/KY,
// Aurora IL/CO/ON, Lakewood CA/CO/WA, Smyrna GA/TN) stay in both
// lists on purpose: the resolver's tie outcome and the one-tap
// candidate pick handle them, with state/country hints breaking
// the tie at intake.
// Build -59 (Jeff, 2026-10-30): Miami RESTORED as a full market.
// Jeff removed Miami in the 2026-10-23 reset above and reversed
// that call the same day as -52 ("add miami and all surrounding
// locations of metro area"): the Miami market below carries the
// full tri-county metro footprint - Miami-Dade, Broward and Palm
// Beach counties, 48 places people type - so a sign-up typing
// Fort Lauderdale or Boca Raton files into Miami exactly the way
// a Clarksville sign-up files into Nashville. The roster is 38
// markets; the country set is unchanged. Miami starts NOT live,
// like every unlaunched market (the live-flag default lives in
// router.js): it files and counts, it does not launch itself.
// Build -86 (Jeff, 2026-11-02): London becomes a full push
// market - "go hard with it just as much" as the US pump
// markets. The typed entry below has existed since 2026-10-18;
// this build's work is the surfaces around it (a real London
// claim-welcome photo, and a UK ad-labelling note in the claim
// and join forms mirroring the Dubai permit note). The entry
// itself is unchanged - same id, label, country and city list -
// so the resolver's pinned outcomes hold (bare "London" stays
// the Columbus/London tie; the United Kingdom hint picks this
// market) and London starts NOT live like every unlaunched
// market: creator founding sign-ups only, no launch date and
// no businesses promised anywhere on the creator surfaces.
// Build -117 (Jeff, 2026-11-03): New Zealand joins the roster —
// Auckland (removed in the 2026-10-23 reset) is restored and
// Wellington and Christchurch are added, each with its genuine
// metro-area list (the market contains its surrounding towns;
// the list entries are the area filter layer, the same pattern
// as London). The roster is 41 markets in 9 countries. The NZ
// markets carry no currency override: currency-by-market
// (Build -89) is an optional per-market entry, London is the
// only market that carries one, and Manchester ships without
// one — so NZ creators default to USD ($, $50 paid floor) like
// Manchester's do until Jeff approves an NZD price book and
// floor the way he approved GBP for London (Builds -89/-103).
// Area names that already file to another market's list stay
// out of the NZ lists (Henderson stays Las Vegas's pinned
// outcome; St Albans, Sydenham and Beckenham stay London's),
// except "Wellington" itself, which sits in Miami's city list
// as the Palm Beach town: the two-market tie is the designed
// outcome there, the same shape as bare "London" tying
// Columbus and London, and the New Zealand hint resolves it.
// Build -265 (Jeff, 2026-12-01): Fayetteville, NC and
// Milwaukee, WI join the roster as founding markets under
// Jeff's standing new-city rule (a decent-size city a signup
// lands from becomes its own market) — Fayetteville ruled on
// 2026-11-29 after Holworks signed up under "Not listed yet",
// Milwaukee ordered by Jeff on 2026-12-01 after augieray
// signed up under "Not listed" (his own profile states
// Milwaukee, WI). Each carries its genuine metro-area city
// list below, and the Build -265 refile pass in router.js
// files the two stranded records. The roster is 58 markets;
// the country set is unchanged, and both markets start NOT
// live like every unlaunched market.
// Build -318 (Jeff, 2026-12-11): five South Africa founding
// markets join the roster — Cape Town, Johannesburg, Durban,
// Pretoria and Stellenbosch, each with its genuine metro-area
// city list below (see the per-market notes at the entries).
// South Africa joins the country set. The roster is 70
// markets at that build, and all five start NOT live like
// every unlaunched market.
// Build -345 (Jeff, 2026-12-12): Honolulu joins the roster
// as the 71st founding market on Jeff's explicit order
// ("make it all live and Honolulu our new city" — a
// founding-market stand-up only, NOT a market launch; see
// the per-market note at the entry). The roster is 71
// markets; the country set is unchanged (the United States
// is already counted), and Honolulu starts NOT live like
// every unlaunched market.
// Build -346 (Jeff, 2026-12-12): three more founding markets
// join the roster — São Paulo (Brazil) and Bogotá (Colombia)
// on Jeff's explicit order, and Gqeberha (South Africa) under
// Jeff's standing new-city rule (a verified Gqeberha creator
// was waiting on a market string that resolved to nothing;
// Gqeberha is its own founding market, NOT an alias of any
// other market — Port Elizabeth is its former name and folds
// to it, the Hampton Roads pattern). Brazil and Colombia join
// the country set. The roster is 74 markets across 20
// countries, and all three start NOT live like every
// unlaunched market.
// Build -376 (Jeff, 2026-12-13): Medellín joins the roster
// as a founding market on Jeff's explicit order, placed
// right after Bogotá. Colombia is already in the country
// set, so the roster is 75 markets across 20 countries,
// and Medellín starts NOT live like every unlaunched
// market.
// Build -388 (Jeff, 2026-12-14): Jacksonville, Florida joins
// the roster as a founding market on Jeff's explicit order,
// placed right after Miami, in the Tampa/Orlando/Miami shape
// (a US entry: no currency/currencySymbol/paidFloor fields).
// The United States is already in the country set, so the
// roster is 76 markets across 20 countries, and Jacksonville
// starts NOT live like every unlaunched market. Two of its
// genuine metro cities are deliberate SHARED names under the
// existing Columbia/Bellevue tie pattern: "Atlantic Beach"
// (also Atlantic Beach, South Carolina, in Myrtle Beach's
// list) and "Hilliard" (also Hilliard, Ohio, in Columbus's
// list). Bare typed resolution for those two strings is
// ambiguous; the state hint breaks the tie (FL files
// Jacksonville, SC files Myrtle Beach, OH files Columbus).
// Build -400 (Jeff, 2026-12-15): Singapore joins the roster
// as a founding market on Jeff's explicit order, restored
// verbatim from its original entry (removed in the
// 2026-10-23 roster reset). Singapore is a NEW country in
// the set, so the roster is 77 markets across 21 countries.
// A city-state with a single-city list: cities ["Singapore"].
// Singapore carries NO currency/currencySymbol/paidFloor
// fields, so the standard USD book and $50 floor apply; no
// SGD book exists. Singapore starts NOT live like every
// unlaunched market.
// Build -418 (Jeff, 2026-12-15): eight England founding
// markets join the roster on Jeff's England hyper-focus
// order ("build us up big on England... even if we need
// to open other markets there"): Leeds, Liverpool,
// Bristol, Sheffield, Newcastle, Brighton, Nottingham
// and Oxford, placed in the UK block right after
// Birmingham (see the per-market notes at the entries).
// Each was harvested the same night with a real measured
// creator cluster and carries its genuine metro-area
// city list. Every one carries the identical GBP
// override as London (Build -89) and Manchester
// (Build -118) — every UK market prices in pounds: £40
// paid floor, GBP founding book (planBookFor("GBP")).
// The roster is 85 markets across 21 countries; the
// country set is unchanged, and all eight start NOT
// live like every unlaunched market — founding
// sign-ups only. Singapore stays the only live market.
// Build -421 (Jeff, 2026-12-16): Salt Lake City joins the
// roster as a founding market on Jeff's explicit order
// (listed, NOT live — the triple-ask ruling: a listing
// fix, not a launch). Salt Lake City already had four
// Learn pages on the site but no market to choose; this
// build closes that mirror anomaly. The entry mirrors a
// standard US market exactly (Denver's shape): no
// currency fields, so the USD founding book
// ($199/$349/$699) and the $50 paid floor apply. It
// carries its genuine metro-area city list (the Salt
// Lake valley and the Davis County commuter corridor),
// placed right after Denver. The shared-name discipline
// was run programmatically against every other market's
// name and city list: ZERO overlap. The roster is 86
// markets across 21 countries (the United States is
// already counted), and Salt Lake City starts NOT live
// like every unlaunched market — founding sign-ups
// only. NO market is live: the live flags stand empty
// since Build -419. This build also backfills the
// MARKET_COORDS points for the eight Build -418 England
// markets, which shipped without them (the Build -364
// invariant is that every market carries its point).
// Build -425 (Jeff, 2026-12-16): Jeff's new ruling — a
// city a creator fills in gets its metro added. Two
// applications in one build, both LISTED only (nothing
// goes live; the live flags stand empty): (1) Sarasota
// joins the Tampa market's city list with its own metro
// towns Bradenton, Venice and North Port — Sarasota is
// the anchor of the Sarasota–Bradenton metro directly
// south of Tampa Bay, and a pending creator
// (Tylerkarol1) typed Sarasota and sat in "Not listed
// yet"; the four towns fold into Tampa, the nearest
// market, the Hampton Roads pattern. (2) Manila joins
// the roster as a NEW founding market (Metro Manila,
// Philippines) because a pending creator
// (itscholotolentino) typed Pasig, a Metro Manila city
// in no market's footprint — Pasig is its own metro, so
// it earns its own market rather than folding into
// another. Manila carries NO currency/currencySymbol/
// paidFloor fields, so the standard USD founding book
// ($199/$349/$699) and the $50 paid floor apply — the
// San Juan / South Africa no-override shape (Build
// -318), NOT a local-currency book: Jeff has not ruled
// a peso book, and Singapore's SGD book (Build -401)
// exists only because he set those tiers himself. The
// Philippines joins the country set, so the roster is
// 87 markets across 22 countries, and Manila starts
// NOT live like every unlaunched market. "Philippines"
// and "ph" join COUNTRY_ALIASES in the Build -268/-346
// pattern. One deliberate shared name: "San Juan" is a
// Metro Manila city AND the Puerto Rico market's name —
// a bare typed "San Juan" is a designed tie (the
// Columbus "London" pattern), broken by the country
// hint. A flag-gated refile pass in router.js (the
// Build -207/-265/-268/-270/-271/-282 shape, narrowed
// to Tampa and Manila) files the still-unlisted records
// whose typed cities now resolve uniquely to one of the
// two.
// Build -430 (Jeff, 2026-12-16): the Sarasota half of
// Build -425 is CORRECTED. Jeff's ruling: Sarasota is
// its OWN metro (the Sarasota–Bradenton MSA), separate
// from Tampa Bay — he never ordered it folded into
// Tampa. Tampa's city list is restored to its exact
// pre--425 21 towns, and Sarasota stands as its own
// founding market directly after Tampa with its genuine
// 16-town metro list. Manila (the other half of -425)
// is untouched. The roster is 88 markets across 22
// countries, 40 of them United States. Sarasota starts
// LISTED, NOT live, like every unlaunched market: NO
// market is live and the live flags stand empty. One
// deliberate shared name: "Englewood" sits in both
// Sarasota's and Denver's lists — a bare typed
// "Englewood" resolves ambiguous by design, "Englewood,
// FL" files Sarasota and "Englewood, CO" files Denver
// (the state hint breaks the tie). Every other Sarasota
// town has zero overlap with any other market, verified
// programmatically. The flag-gated refile430 pass in
// router.js files the records the -425 fold stranded:
// Tampa-market or unlisted records whose typed city now
// resolves uniquely to Sarasota (Tylerkarol1, typed
// Sarasota, filed under Tampa by refile_loader425,
// is the known case).
// Build -460 (Jeff, 2026-12-19: "Okay go. Build and
// send"): India joins the roster — eight founding
// markets (Delhi, Mumbai, Bengaluru, Hyderabad, Chennai,
// Kolkata, Pune, Ahmedabad), harvested the same night
// (184 verified creators benched across the eight).
// India joins the country set, so the roster is 96
// markets across 23 countries. All eight are LISTED
// only, NOT live, like every unlaunched market — the
// live flags stand empty; founding sign-ups only. All
// eight price in INR from the India founding book Jeff
// locked the same night (INR_PLANS below: ₹4,999 /
// ₹9,999 / ₹19,999 a month for 5 / 10 / 20 visits,
// ₹2,000 founding credit, month to month, unused
// visits roll one month; the $50 paid floor lands at
// ₹4,500, the clean local point at USD/INR ~92.4).
// "India", "in" and "bharat" join COUNTRY_ALIASES in
// the Build -268/-346 pattern. The shared-name
// discipline was run programmatically against every
// other market's name and city list: ZERO overlap.
// Build -468 (Jeff, 2026-12-21): the Christmas-map
// listing build — 26 markets join the roster (Bangkok,
// Kuala Lumpur, Jakarta, Bali, Ho Chi Minh City, Hanoi,
// Phnom Penh, Yangon, Vientiane, Bandar Seri Begawan,
// Tel Aviv, Cairo, Istanbul, Doha, Riyadh, Jeddah,
// Amman, Kuwait City, Beirut, Muscat, Manama, Karachi,
// Lahore, Dhaka, Colombo, Kathmandu) so the Dec 24/25
// send map (non-Christmas-celebrating countries only)
// has real markets to send to. Jeff's condition: Stripe
// or a currency solution must work in each market —
// verified against Stripe's supported-currencies
// documentation for a US account (2026-12-21): every new
// market prices in its local currency from a new
// founding book EXCEPT Kuwait City, because Stripe
// restricts KWD presentment to UAE-based accounts;
// Kuwait City rides the USD book (the Manila shape).
// The new books are crew conversions of the USD canon
// at spot, rounded to clean local points (the Build
// -118 way), each paidFloor crew-derived the same way.
// 22 countries join the country set, so the roster is
// 136 markets across 45 countries. All 26 start NOT
// live: NO market is live and the live flags stand
// empty. The shared-name discipline was run
// programmatically against every other market's name
// and city list before shipping.
// Build -471 (Jeff, 2026-12-22): the Italy + Greece
// listing build — nine markets join the roster (Rome,
// Milan, Florence, Naples, Bologna, Turin, Venice,
// Athens, Thessaloniki), LISTED only, active as an
// option in the platform; NO market is live. Italy and
// Greece join the country set, so the roster is 147
// markets. Every new market prices in EUR from the
// existing EUR founding book (EUR_PLANS, Builds
// -127/-128) with the €45 paid floor, the Dublin/Paris
// shape — no new book. "Italy", "italia" and "it" and
// "Greece", "hellas", "ellada" and "gr" join
// COUNTRY_ALIASES in the Build -268/-346 pattern. The
// shared-name discipline was run programmatically
// against every other market's name and city list
// before shipping.

const MARKETS = [
  {
    id: "hampton-roads",
    name: "Virginia Beach",
    label: "Virginia Beach (Hampton Roads)",
    country: "United States",
    cities: ["Virginia Beach", "Norfolk", "Chesapeake", "Portsmouth", "Suffolk", "Newport News", "Hampton", "Williamsburg", "Poquoson", "Yorktown"],
  },
  {
    id: "richmond",
    name: "Richmond",
    label: "Richmond, Virginia",
    country: "United States",
    cities: ["Richmond", "Petersburg", "Colonial Heights", "Hopewell", "Ashland", "Mechanicsville", "Glen Allen", "Midlothian", "Chester", "Bon Air", "Tuckahoe", "Lakeside", "Highland Springs", "Sandston", "Powhatan", "Goochland"],
  },
  {
    id: "washington-dc",
    name: "Washington DC",
    label: "Washington DC metro",
    country: "United States",
    cities: ["Washington DC", "Arlington", "Alexandria", "Fairfax", "Falls Church", "Vienna", "McLean", "Tysons", "Reston", "Herndon", "Ashburn", "Leesburg", "Manassas", "Springfield", "Annandale", "Bethesda", "Silver Spring", "Rockville", "Gaithersburg", "Frederick", "Chevy Chase", "Takoma Park", "College Park", "Hyattsville", "Greenbelt", "Bowie"],
  },
  {
    id: "raleigh",
    name: "Raleigh",
    label: "Raleigh, North Carolina (the Triangle)",
    country: "United States",
    cities: ["Raleigh", "Cary", "Apex", "Wake Forest", "Garner", "Holly Springs", "Fuquay-Varina", "Morrisville", "Knightdale", "Wendell", "Zebulon", "Rolesville", "Clayton", "Durham", "Chapel Hill", "Carrboro"],
  },
  {
    id: "charlotte",
    name: "Charlotte",
    label: "Charlotte, North Carolina",
    country: "United States",
    cities: ["Charlotte", "Concord", "Gastonia", "Rock Hill", "Fort Mill", "Huntersville", "Cornelius", "Davidson", "Mooresville", "Matthews", "Mint Hill", "Pineville", "Indian Trail", "Monroe", "Waxhaw", "Harrisburg", "Kannapolis", "Belmont", "Mount Holly", "Lake Wylie"],
  },
  {
    // Fayetteville (Jeff, 2026-11-29): a founding market under
    // Jeff's standing new-city rule after Holworks signed up
    // there under "Not listed yet" — Fayetteville is its own
    // established metro (Cumberland and Hoke counties, over half
    // a million people), an hour from Raleigh, so it stands as
    // its OWN market and does not roll into Raleigh. Build -265
    // adds the entry (Jeff's go-ahead, 2026-12-01); the -265
    // refile pass in router.js files the stranded record (see
    // maybeRefileNewMarkets265). ONE market containing
    // Fayetteville plus its metro towns — the -52 rule: a
    // sign-up typing a place inside the area files into this
    // market. Like every unlaunched market Fayetteville starts
    // NOT live (the live-flag default lives in router.js): it
    // files and counts, it does not launch itself.
    id: "fayetteville",
    name: "Fayetteville",
    label: "Fayetteville, North Carolina",
    country: "United States",
    cities: ["Fayetteville", "Fort Bragg", "Fort Liberty", "Spring Lake", "Hope Mills", "Raeford", "Eastover", "Stedman", "Wade", "Godwin", "Linden", "Falcon", "Parkton"],
  },
  {
    // Build -490 (Jeff, ordered 2026-12-24): Wilmington, North
    // Carolina joins the roster as a LISTED market, placed
    // immediately after Fayetteville with the North Carolina
    // markets, in the same US shape: no currency/
    // currencySymbol/paidFloor fields (the standard USD book
    // and $50 floor apply). (A Wilmington market existed in the
    // founding roster and was removed in the 2026-10-23 reset;
    // this restores it for North Carolina.) The city list is
    // the genuine metro: New Hanover, Brunswick and Pender
    // county places people type. "Wilmington" itself stays in
    // Philadelphia's list (Wilmington, Delaware): a bare
    // "Wilmington" now resolves ambiguous between the two and
    // the state hint breaks the tie at intake (DE files
    // Philadelphia, NC files Wilmington) instead of silently
    // auto-filing every Wilmington to Philadelphia. "Hampstead"
    // (also in London's list), "Southport" (also in
    // Liverpool's) and "Myrtle Grove" (also in Pensacola's)
    // are deliberate shared names under the same rule.
    // Wilmington starts NOT live like every unlaunched market.
    id: "wilmington",
    name: "Wilmington",
    label: "Wilmington, North Carolina",
    country: "United States",
    cities: ["Wilmington", "Carolina Beach", "Wrightsville Beach", "Kure Beach", "Hampstead", "Leland", "Southport", "Oak Island", "Burgaw", "Castle Hayne", "Murraysville", "Myrtle Grove", "Ogden", "Porters Neck", "Belville", "Navassa", "Winnabow", "Rocky Point", "Surf City", "Topsail Beach", "North Topsail Beach", "Holly Ridge", "Shallotte", "Bolivia", "Wallace"],
  },
  {
    // Build -508 (Jeff, 2027-01-02): Asheville joins the
    // roster under the create-the-city rule — a ready
    // creator is based in Asheville and waiting, so the
    // market is created (listed, inviting, NOT live) and
    // her record is set to it after this deploy. Asheville
    // sits with the North Carolina markets in the standard
    // US shape: no currency/currencySymbol/paidFloor
    // fields (the standard USD book and $50 floor apply).
    // The city list is the genuine Asheville metro
    // (Buncombe, Henderson, Haywood, Madison and
    // Transylvania counties). Three names are designed
    // state-hint ties in the Sarasota/Englewood pattern:
    // "Hendersonville" and "Fairview" also sit in
    // Nashville's list (the Tennessee towns) and "Canton"
    // in Detroit's (the Michigan town) — MARKET_STATES
    // carries Asheville ["NC"] so the NC hint steers its
    // towns here and the TN/MI hints steer them home.
    // Every other town was checked programmatically
    // against every other market's city list: ZERO
    // overlap. Asheville starts NOT live like every
    // unlaunched market.
    id: "asheville",
    name: "Asheville",
    label: "Asheville, North Carolina",
    country: "United States",
    cities: ["Asheville", "Hendersonville", "Brevard", "Waynesville", "Black Mountain", "Weaverville", "Mars Hill", "Canton", "Fletcher", "Arden", "Swannanoa", "Candler", "Leicester", "Woodfin", "Biltmore Forest", "Mills River", "Flat Rock", "Etowah", "Clyde", "Lake Junaluska", "Maggie Valley", "Fairview", "Saluda", "Marshall", "Montreat"],
  },
  {
    id: "baltimore",
    name: "Baltimore",
    label: "Baltimore, Maryland",
    country: "United States",
    cities: ["Baltimore", "Towson", "Columbia", "Annapolis", "Glen Burnie", "Dundalk", "Ellicott City", "Owings Mills", "Catonsville", "Essex", "Randallstown", "Pikesville", "Severna Park", "Pasadena", "Bel Air", "Aberdeen", "Havre de Grace", "Westminster", "Eldersburg", "Reisterstown", "Parkville", "Middle River"],
  },
  {
    id: "atlanta",
    name: "Atlanta",
    label: "Atlanta, Georgia",
    country: "United States",
    cities: ["Atlanta", "Decatur", "Marietta", "Sandy Springs", "Roswell", "Alpharetta", "Johns Creek", "Brookhaven", "Dunwoody", "Chamblee", "Tucker", "Norcross", "Duluth", "Smyrna", "Vinings", "Kennesaw", "Woodstock", "Acworth", "East Point", "College Park", "Peachtree Corners", "Snellville", "Lawrenceville", "Stockbridge"],
  },
  {
    id: "nashville",
    name: "Nashville",
    label: "Nashville, Tennessee",
    country: "United States",
    cities: ["Nashville", "Clarksville", "Murfreesboro", "Franklin", "Hendersonville", "Smyrna", "Brentwood", "Gallatin", "Mt. Juliet", "Lebanon", "Spring Hill", "Columbia", "Dickson", "Goodlettsville", "La Vergne", "Nolensville", "Springfield", "White House", "Portland", "Ashland City", "Fairview", "Thompson's Station", "Greenbrier", "Pleasant View"],
  },
  {
    id: "austin",
    name: "Austin",
    label: "Austin, Texas",
    country: "United States",
    cities: ["Austin", "Round Rock", "Cedar Park", "Pflugerville", "Georgetown", "Leander", "San Marcos", "Kyle", "Buda", "Lakeway", "Bee Cave", "Dripping Springs", "Manor", "Elgin", "Taylor", "Hutto", "Liberty Hill", "West Lake Hills", "Sunset Valley"],
  },
  {
    // Build -384 (Jeff, via the Signup Dip audit, 2026-12-13):
    // this market IS the Dallas–Fort Worth metroplex — Fort Worth
    // is its second city — so its canonical name is the full
    // metro name and its label names both anchors. Before this
    // build the roster called it just "Dallas", so a claim link
    // carrying "Dallas-Fort Worth" (the string outreach uses)
    // rendered an invite naming only Dallas, and the link could
    // never pass the claim-link preflight. The short string
    // "Dallas" now folds INTO the full name in
    // MARKET_NAME_ALIASES, exactly the way legacy "Hampton Roads"
    // folds into "Virginia Beach"; no stored record is rewritten.
    id: "dallas",
    name: "Dallas-Fort Worth",
    label: "Dallas-Fort Worth, Texas",
    country: "United States",
    cities: ["Dallas", "Fort Worth", "Arlington", "Plano", "Irving", "Garland", "Grand Prairie", "McKinney", "Frisco", "Richardson", "Mesquite", "Carrollton", "Denton", "Lewisville", "Allen", "Flower Mound", "Mansfield", "Grapevine", "Coppell", "Rockwall", "Keller", "The Colony", "Duncanville", "Southlake", "Hurst"],
  },
  {
    id: "chicago",
    name: "Chicago",
    label: "Chicago, Illinois",
    country: "United States",
    cities: ["Chicago", "Evanston", "Skokie", "Oak Park", "Cicero", "Naperville", "Aurora", "Joliet", "Schaumburg", "Wheaton", "Downers Grove", "Elmhurst", "Oak Lawn", "Tinley Park", "Orland Park", "Bolingbrook", "Hoffman Estates", "Palatine", "Arlington Heights", "Waukegan", "Elgin", "Glenview", "Des Plaines", "Highland Park", "Gary", "Hammond"],
  },
  {
    // Milwaukee (Jeff, 2026-12-01): a founding market under
    // Jeff's standing new-city rule after augieray (Augie Ray)
    // signed up under "Not listed" — his own profile states
    // Milwaukee, WI, and the metro is well over a million
    // people, so it stands as its OWN market. Jeff's order the
    // same day ("Go for it", then "Go ahead and add them")
    // puts it on the roster in Build -265 alongside
    // Fayetteville; the -265 refile pass in router.js files
    // the stranded record (see maybeRefileNewMarkets265). ONE
    // market containing Milwaukee plus its metro towns (the
    // Milwaukee-Waukesha metro and Racine) — the -52 rule: a
    // sign-up typing a place inside the area files into this
    // market. Two names are shared with other metros on
    // purpose (Franklin with Nashville, Glendale with Los
    // Angeles): the resolver's state hint (WI) breaks the tie
    // at intake, the same pinned shape as the other shared
    // names documented above. Like every unlaunched market
    // Milwaukee starts NOT live (the live-flag default lives
    // in router.js): it files and counts, it does not launch
    // itself. The roster is 58 markets; the country set is
    // unchanged.
    id: "milwaukee",
    name: "Milwaukee",
    label: "Milwaukee, Wisconsin",
    country: "United States",
    cities: ["Milwaukee", "Waukesha", "Wauwatosa", "West Allis", "Brookfield", "New Berlin", "Oak Creek", "Menomonee Falls", "Mequon", "Franklin", "Greenfield", "South Milwaukee", "Cudahy", "Greendale", "Hales Corners", "Shorewood", "Whitefish Bay", "Glendale", "Brown Deer", "Pewaukee", "Muskego", "Racine", "Germantown", "West Bend"],
  },
  {
    id: "los-angeles",
    name: "Los Angeles",
    label: "Los Angeles, California",
    country: "United States",
    cities: ["Los Angeles", "Long Beach", "Santa Monica", "Pasadena", "Glendale", "Burbank", "Inglewood", "Torrance", "Pomona", "Downey", "West Covina", "El Monte", "Whittier", "Alhambra", "Culver City", "Beverly Hills", "Manhattan Beach", "Redondo Beach", "Compton", "Lakewood", "Norwalk", "Carson", "Santa Clarita", "Arcadia", "Monterey Park"],
  },
  {
    // NYC (Jeff, 2026-11-15): New York City joins the roster as a
    // core market. ONE market containing the five boroughs plus
    // the typed forms people actually use (bare "New York",
    // "Bronx" without "The") and the closest metro towns in the
    // market's area (Westchester's southern tier and the Hudson
    // waterfront: Yonkers, Mount Vernon, New Rochelle, White
    // Plains, Jersey City, Hoboken) — the -52 rule: a sign-up
    // typing a place inside the area files into this market.
    // "Brooklyn" also sits in Wellington's list (the Wellington
    // suburb of the same name): the shared-name tie is the
    // designed outcome, with the state/country hint breaking it
    // at intake, the same shape as the other pinned two-metro
    // names documented above. Like every unlaunched market NYC
    // starts NOT live (the live-flag default lives in router.js):
    // it files and counts, it does not launch itself. The roster
    // is 46 markets; the country set is unchanged.
    id: "new-york-city",
    name: "New York City",
    label: "New York City, New York",
    country: "United States",
    cities: ["New York City", "New York", "Manhattan", "Brooklyn", "Queens", "The Bronx", "Bronx", "Staten Island", "Harlem", "Astoria", "Flushing", "Long Island City", "Jamaica", "Yonkers", "Mount Vernon", "New Rochelle", "White Plains", "Jersey City", "Hoboken"],
  },
  {
    // Boston (Jeff, 2026-11-16): Boston joins the roster after a
    // Boston creator signed up and filed as "not listed" — Jeff
    // ordered the market added and the creator placed in it. ONE
    // market containing Boston plus the inner-core metro towns in
    // the market's area (Cambridge, Somerville, Brookline, Quincy,
    // Newton and the rest of the ring) — the -52 rule: a sign-up
    // typing a place inside the area files into this market. A few
    // names here also sit in other markets' lists (Arlington in
    // Dallas and Washington DC, Chelsea in London, Everett in
    // Seattle, Milton in Toronto, Winchester in Las Vegas, Belmont
    // in Charlotte): each such name resolves ambiguous rather than
    // mis-filing, and the shared-name tie is the designed outcome,
    // with the state/country hint breaking it at intake, the same
    // shape as the other pinned two-metro names documented above.
    // Like every unlaunched market Boston starts
    // NOT live (the live-flag default lives in router.js): it files
    // and counts, it does not launch itself. The roster is 47
    // markets; the country set is unchanged.
    id: "boston",
    name: "Boston",
    label: "Boston, Massachusetts",
    country: "United States",
    cities: ["Boston", "Cambridge", "Somerville", "Brookline", "Quincy", "Newton", "Medford", "Malden", "Waltham", "Arlington", "Watertown", "Belmont", "Chelsea", "Everett", "Revere", "Winthrop", "Milton", "Dedham", "Needham", "Wellesley", "Lexington", "Winchester"],
  },
  {
    // Charlottesville (Jeff, 2026-11-18): Charlottesville rejoins
    // the roster (it was removed in the 2026-10-23 reset) after a
    // creator signed up there and filed as "not listed" — Jeff's
    // standing rule: when a signup lands in "Not listed yet" and we
    // know the city, we add that city as a market right away and
    // file the creator under it (the Build -207 refile pass files
    // the stranded record; see router.js maybeRefileCharlottesville207).
    // ONE market containing Charlottesville plus its metro towns
    // (Albemarle, Greene, Fluvanna and Nelson county places people
    // type) — the -52 rule: a sign-up typing a place inside the
    // area files into this market. Like every unlaunched market
    // Charlottesville starts NOT live (the live-flag default lives
    // in router.js): it files and counts, it does not launch
    // itself. The roster is 48 markets; the country set is
    // unchanged.
    id: "charlottesville",
    name: "Charlottesville",
    label: "Charlottesville, Virginia",
    country: "United States",
    cities: ["Charlottesville", "Crozet", "Keswick", "Earlysville", "Ivy", "Free Union", "Palmyra", "Lake Monticello", "Scottsville", "Ruckersville", "Stanardsville", "Nellysford", "Afton", "Zion Crossroads", "Gordonsville", "Barboursville"],
  },
  {
    id: "san-diego",
    name: "San Diego",
    label: "San Diego, California",
    country: "United States",
    cities: ["San Diego", "Chula Vista", "Oceanside", "Escondido", "Carlsbad", "El Cajon", "Vista", "San Marcos", "Encinitas", "La Mesa", "Santee", "Poway", "National City", "Solana Beach", "Del Mar", "Coronado", "Imperial Beach", "Lemon Grove", "Fallbrook"],
  },
  {
    id: "san-francisco",
    name: "San Francisco",
    label: "San Francisco, California",
    country: "United States",
    cities: ["San Francisco", "Oakland", "Berkeley", "Daly City", "San Mateo", "Fremont", "Hayward", "Richmond", "San Rafael", "Walnut Creek", "Concord"],
  },
  {
    // Build -490 (Jeff, ordered 2026-12-24): Sacramento joins
    // the roster as a LISTED market, placed immediately after
    // San Francisco with the California markets, in the same US
    // shape: no currency/currencySymbol/paidFloor fields (the
    // standard USD book and $50 floor apply). The city list is
    // the genuine metro: Sacramento, Placer, El Dorado and Yolo
    // county places people type. "Roseville", "Lincoln" and
    // "Auburn" are deliberate shared names (Roseville also sits
    // in Minneapolis's and Detroit's lists, Lincoln in
    // Christchurch's, Auburn in Seattle's and Sydney's): each
    // resolves ambiguous rather than mis-filing, with the
    // state/country hint breaking the tie at intake.
    // Sacramento starts NOT live like every unlaunched market.
    id: "sacramento",
    name: "Sacramento",
    label: "Sacramento, California",
    country: "United States",
    cities: ["Sacramento", "West Sacramento", "Elk Grove", "Roseville", "Rocklin", "Lincoln", "Folsom", "Rancho Cordova", "Citrus Heights", "Davis", "Woodland", "Carmichael", "Fair Oaks", "Orangevale", "Antelope", "Rio Linda", "El Dorado Hills", "Cameron Park", "Placerville", "Galt", "Dixon", "Winters", "Auburn"],
  },
  {
    // Build -504 (Jeff, 2026-12-31): Santa Barbara joins
    // the roster under the create-the-city rule — a ready
    // creator is based in Santa Barbara and waiting, so
    // the market is created (listed, inviting, NOT live)
    // and her record is set to it after this deploy.
    // Santa Barbara sits with the California markets in
    // the standard US shape: no currency/currencySymbol/
    // paidFloor fields (the standard USD book and $50
    // floor apply). The city list is the genuine Santa
    // Barbara metro plus the Santa Maria valley and the
    // closest Ventura County neighbors — checked
    // programmatically against every other market's city
    // list, ZERO overlap. Santa Barbara starts NOT live
    // like every unlaunched market.
    id: "santa-barbara",
    name: "Santa Barbara",
    label: "Santa Barbara, California",
    country: "United States",
    cities: ["Santa Barbara", "Goleta", "Carpinteria", "Montecito", "Isla Vista", "Summerland", "Santa Maria", "Lompoc", "Buellton", "Solvang", "Santa Ynez", "Ventura", "Oxnard", "Camarillo"],
  },
  {
    id: "seattle",
    name: "Seattle",
    label: "Seattle, Washington",
    country: "United States",
    cities: ["Seattle", "Bellevue", "Tacoma", "Everett", "Renton", "Kent", "Federal Way", "Redmond", "Kirkland", "Shoreline", "Burien", "Auburn", "Lakewood", "Lynnwood", "Bothell", "Edmonds", "Sammamish", "Issaquah", "Tukwila", "SeaTac", "Woodinville", "Marysville"],
  },
  {
    id: "tampa",
    name: "Tampa",
    label: "Tampa, Florida",
    country: "United States",
    // Build -430 correction (Jeff, 2026-12-16): the four
    // Sarasota-metro towns Build -425 folded into this
    // list (Sarasota, Bradenton, Venice, North Port) are
    // removed and this entry is restored to its exact
    // pre--425 form — Sarasota is its own metro and
    // stands as its own market directly below.
    cities: ["Tampa", "St. Petersburg", "Clearwater", "Brandon", "Largo", "Lakeland", "Palm Harbor", "Pinellas Park", "Plant City", "Dunedin", "Safety Harbor", "Seminole", "Tarpon Springs", "Wesley Chapel", "Riverview", "Valrico", "Temple Terrace", "Oldsmar", "New Port Richey", "Zephyrhills", "Spring Hill"],
  },
  {
    // Build -430 (Jeff, 2026-12-16): Sarasota stands as
    // its own founding market — the Sarasota–Bradenton
    // MSA is its own metro, separate from Tampa Bay
    // (Build -425 folded its towns into Tampa; Jeff
    // corrected that the same day). The entry is in the
    // standard US shape: no currency fields, so the USD
    // founding book ($199/$349/$699) and the $50 paid
    // floor apply. The city list is the genuine metro:
    // Sarasota and Manatee counties plus the barrier
    // islands and the south-county towns, so a sign-up
    // typing Bradenton or Siesta Key files into Sarasota
    // the same way a Clarksville sign-up files into
    // Nashville. One deliberate shared name: "Englewood"
    // also sits in Denver's list — a bare typed
    // "Englewood" is a designed tie, broken by the state
    // hint (FL files Sarasota, CO files Denver). Every
    // other town was checked programmatically against
    // every other market's name and city list: ZERO
    // overlap. Like every unlaunched market Sarasota
    // starts NOT live (the live-flag default lives in
    // router.js): it files and counts, it does not
    // launch itself. The roster is 88 markets.
    id: "sarasota",
    name: "Sarasota",
    label: "Sarasota, Florida",
    country: "United States",
    cities: ["Sarasota", "Bradenton", "Venice", "North Port", "Lakewood Ranch", "Siesta Key", "Longboat Key", "Palmetto", "Englewood", "Osprey", "Nokomis", "Ellenton", "Parrish", "Anna Maria", "Holmes Beach", "Bradenton Beach"],
  },
  {
    id: "phoenix",
    name: "Phoenix",
    label: "Phoenix, Arizona",
    country: "United States",
    cities: ["Phoenix", "Scottsdale", "Mesa", "Chandler", "Gilbert", "Glendale", "Tempe", "Peoria", "Surprise", "Goodyear", "Avondale", "Buckeye", "Queen Creek", "Apache Junction", "Fountain Hills", "Paradise Valley", "Cave Creek", "Sun City", "El Mirage", "Tolleson", "Maricopa"],
  },
  {
    // Build -490 (Jeff, ordered 2026-12-24): Tucson joins the
    // roster as a LISTED market, placed immediately after
    // Phoenix with the Arizona markets, in the same US shape:
    // no currency/currencySymbol/paidFloor fields (the standard
    // USD book and $50 floor apply). The city list is the
    // genuine Pima County metro people type. No name on the
    // list sits in another market's list. Tucson starts NOT
    // live like every unlaunched market.
    id: "tucson",
    name: "Tucson",
    label: "Tucson, Arizona",
    country: "United States",
    cities: ["Tucson", "South Tucson", "Oro Valley", "Marana", "Sahuarita", "Green Valley", "Vail", "Catalina Foothills", "Casas Adobes", "Tanque Verde", "Flowing Wells", "Drexel Heights", "Picture Rocks", "Three Points", "Corona de Tucson"],
  },
  {
    id: "denver",
    name: "Denver",
    label: "Denver, Colorado",
    country: "United States",
    cities: ["Denver", "Aurora", "Lakewood", "Arvada", "Westminster", "Thornton", "Centennial", "Boulder", "Longmont", "Broomfield", "Littleton", "Englewood", "Parker", "Castle Rock", "Commerce City", "Brighton", "Northglenn", "Golden", "Wheat Ridge", "Greenwood Village", "Lone Tree", "Louisville"],
  },
  {
    // Build -421 (Jeff, 2026-12-16): Salt Lake City joins
    // the roster as a founding market on Jeff's explicit
    // order, LISTED only (see the header note). The entry
    // is in the standard US shape (Denver, Honolulu): no
    // currency fields, so the USD founding book
    // ($199/$349/$699) and the $50 paid floor apply. The
    // city list is the genuine Salt Lake City metro: the
    // Salt Lake valley floor (West Valley City through
    // Draper and Herriman), the east-bench towns
    // (Cottonwood Heights, Holladay, Millcreek), Tooele
    // (the third county of the Salt Lake City MSA), and
    // the Davis County commuter corridor up to Layton, so
    // a sign-up typing Sandy or Bountiful files into Salt
    // Lake City the same way a Clarksville sign-up files
    // into Nashville. Ogden and Provo are their own
    // metros and are NOT in this list; they earn their
    // own markets on genuine interest, per Jeff's
    // standing rule. The shared-name discipline was run
    // programmatically against every other market's name
    // and city list (case-insensitive) and the final list
    // has ZERO overlap — including against Honolulu,
    // whose note (Build -345) deliberately left the
    // Honolulu neighborhood "Salt Lake" out of its list
    // as an ambiguous name; that exclusion stands, and
    // bare "Salt Lake" is not in this market's list
    // either (the anchor is "Salt Lake City"). Like
    // every unlaunched market Salt Lake City starts NOT
    // live (the live-flag default lives in router.js):
    // it files and counts, it does not launch itself.
    // The roster is 86 markets.
    id: "salt-lake-city",
    name: "Salt Lake City",
    label: "Salt Lake City, Utah",
    country: "United States",
    cities: ["Salt Lake City", "West Valley City", "West Jordan", "South Jordan", "Sandy", "Draper", "Riverton", "Herriman", "Murray", "Taylorsville", "Midvale", "South Salt Lake", "Cottonwood Heights", "Holladay", "Millcreek", "Bountiful", "North Salt Lake", "Centerville", "Farmington", "Kaysville", "Layton", "Tooele"],
  },
  {
    id: "minneapolis",
    name: "Minneapolis",
    label: "Minneapolis, Minnesota",
    country: "United States",
    cities: ["Minneapolis", "St. Paul", "Bloomington", "Plymouth", "Brooklyn Park", "Maple Grove", "Woodbury", "Eden Prairie", "Burnsville", "Blaine", "Lakeville", "Minnetonka", "Apple Valley", "Edina", "St. Louis Park", "Shakopee", "Eagan", "Coon Rapids", "Richfield", "Roseville", "Fridley"],
  },
  {
    id: "philadelphia",
    name: "Philadelphia",
    label: "Philadelphia, Pennsylvania",
    country: "United States",
    cities: ["Philadelphia", "Camden", "Cherry Hill", "Wilmington", "Norristown", "Chester", "Upper Darby", "King of Prussia", "Conshohocken", "Ardmore", "Bryn Mawr", "Wayne", "Media", "West Chester", "Doylestown", "Lansdale", "Pottstown", "Phoenixville", "Bensalem", "Levittown", "Collingswood", "Haddonfield", "Moorestown", "Mount Laurel"],
  },
  {
    id: "pittsburgh",
    name: "Pittsburgh",
    label: "Pittsburgh, Pennsylvania",
    country: "United States",
    cities: ["Pittsburgh", "Monroeville", "Bethel Park", "Mount Lebanon", "Penn Hills", "Cranberry Township", "McCandless", "Moon Township", "Upper St. Clair", "Plum", "Murrysville", "Wexford", "Sewickley", "Canonsburg", "Washington", "Beaver", "New Kensington", "Carnegie", "Bridgeville", "West Mifflin"],
  },
  {
    id: "cincinnati",
    name: "Cincinnati",
    label: "Cincinnati, Ohio",
    country: "United States",
    cities: ["Cincinnati", "Covington", "Newport", "Florence", "Mason", "West Chester", "Fairfield", "Hamilton", "Springdale", "Blue Ash", "Sharonville", "Milford", "Loveland", "Lebanon", "Middletown", "Fort Thomas", "Bellevue", "Erlanger", "Independence", "Lawrenceburg", "Montgomery", "Madeira", "Norwood"],
  },
  {
    id: "columbus",
    name: "Columbus",
    label: "Columbus, Ohio",
    country: "United States",
    cities: ["Columbus", "Dublin", "Westerville", "Grove City", "Reynoldsburg", "Upper Arlington", "Hilliard", "Gahanna", "Pickerington", "Worthington", "Bexley", "Whitehall", "Delaware", "Powell", "New Albany", "Canal Winchester", "Marysville", "Lancaster", "Newark", "London"],
  },
  {
    id: "new-orleans",
    name: "New Orleans",
    label: "New Orleans, Louisiana",
    country: "United States",
    cities: ["New Orleans", "Metairie", "Kenner", "Gretna", "Harvey", "Marrero", "Westwego", "Chalmette", "Arabi", "Terrytown", "Belle Chasse", "Slidell", "Mandeville", "Covington", "Laplace", "Destrehan", "Luling", "River Ridge", "Harahan"],
  },
  {
    id: "orlando",
    name: "Orlando",
    label: "Orlando, Florida",
    country: "United States",
    cities: ["Orlando", "Winter Park", "Altamonte Springs", "Kissimmee", "Sanford", "Winter Garden", "Ocoee", "Apopka", "Oviedo", "Lake Mary", "Longwood", "Casselberry", "Maitland", "Winter Springs", "Clermont", "St. Cloud", "Celebration", "Davenport", "Haines City", "Mount Dora"],
  },
  {
    id: "miami",
    name: "Miami",
    label: "Miami, Florida",
    country: "United States",
    cities: ["Miami", "Miami Beach", "Hialeah", "Miami Gardens", "Doral", "Coral Gables", "Kendall", "Homestead", "Florida City", "North Miami", "North Miami Beach", "Aventura", "Sunny Isles Beach", "Miami Lakes", "Hialeah Gardens", "Sweetwater", "Cutler Bay", "Pinecrest", "Palmetto Bay", "Miami Springs", "Opa-locka", "Key Biscayne", "Fort Lauderdale", "Hollywood", "Pembroke Pines", "Miramar", "Coral Springs", "Pompano Beach", "Davie", "Plantation", "Sunrise", "Weston", "Coconut Creek", "Margate", "Lauderhill", "Tamarac", "Deerfield Beach", "Cooper City", "West Palm Beach", "Boca Raton", "Delray Beach", "Boynton Beach", "Lake Worth Beach", "Palm Beach Gardens", "Jupiter", "Wellington", "Riviera Beach", "Greenacres"],
  },
  {
    // Build -388 (Jeff, 2026-12-14): Jacksonville joins the
    // roster as a founding market, placed immediately after
    // Miami, in the Tampa/Orlando/Miami shape: a US entry
    // carrying no currency/currencySymbol/paidFloor fields
    // (the standard USD book and $50 floor apply). The city
    // list is the genuine metro: Duval County plus Nassau,
    // St. Johns, Clay, Baker and Bradford-side suburbs.
    // "Atlantic Beach" and "Hilliard" are deliberate shared
    // names (see the header note): Atlantic Beach, Florida
    // here, Atlantic Beach, South Carolina in Myrtle Beach's
    // list; Hilliard, Florida here, Hilliard, Ohio in
    // Columbus's list. Jacksonville starts NOT live like
    // every unlaunched market.
    id: "jacksonville",
    name: "Jacksonville",
    label: "Jacksonville, Florida",
    country: "United States",
    cities: ["Jacksonville", "Jacksonville Beach", "Neptune Beach", "Atlantic Beach", "Orange Park", "Fleming Island", "Middleburg", "Fruit Cove", "Ponte Vedra Beach", "Nocatee", "St. Augustine", "St. Augustine Beach", "Fernandina Beach", "Yulee", "Callahan", "Green Cove Springs", "Macclenny", "Baldwin", "Hilliard"],
  },
  {
    // Build -469 (Jeff, approved 2026-12-21): Pensacola joins
    // the roster as a LISTED market, placed immediately after
    // Jacksonville with the Florida markets, in the same US
    // shape: no currency/currencySymbol/paidFloor fields (the
    // standard USD book and $50 floor apply). The city list
    // is the genuine metro: Escambia plus Santa Rosa county
    // places people type. "Milton" is a deliberate shared
    // name (also in Toronto's list): each such name resolves
    // ambiguous rather than mis-filing, with the state/country
    // hint breaking the tie at intake. Pensacola starts NOT
    // live like every unlaunched market; the roster is 137
    // markets and no market is flagged live.
    id: "pensacola",
    name: "Pensacola",
    label: "Pensacola, Florida",
    country: "United States",
    cities: ["Pensacola", "Pensacola Beach", "Perdido Key", "Gulf Breeze", "Tiger Point", "Navarre", "Navarre Beach", "Milton", "Pace", "Bagdad", "Jay", "Cantonment", "Gonzalez", "Ferry Pass", "Ensley", "Bellview", "Warrington", "West Pensacola", "Myrtle Grove", "Woodlawn Beach"],
  },
  {
    // Build -470 (Jeff, ordered 2026-12-22): Tri-Cities joins
    // the roster as a LISTED market, placed immediately after
    // Pensacola with the US Southeast markets, in the same US
    // shape: no currency/currencySymbol/paidFloor fields (the
    // standard USD book and $50 floor apply). The city list is
    // the genuine Tri-Cities metro across Northeast Tennessee
    // and Southwest Virginia. Shared names ("Bristol" with the
    // UK market, "Hampton" with Hampton Roads, "Watauga",
    // "Damascus", "Colonial Heights") resolve ambiguous rather
    // than mis-filing, with the state hint breaking the tie at
    // intake. Tri-Cities starts NOT live like every unlaunched
    // market; the roster is 138 markets and no market is
    // flagged live.
    id: "tri-cities",
    name: "Tri-Cities",
    label: "Tri-Cities, Tennessee-Virginia",
    country: "United States",
    cities: ["Kingsport", "Johnson City", "Bristol", "Jonesborough", "Elizabethton", "Greeneville", "Erwin", "Gray", "Blountville", "Piney Flats", "Abingdon", "Gate City", "Damascus", "Rogersville", "Church Hill", "Mount Carmel", "Watauga", "Hampton", "Unicoi", "Colonial Heights"],
  },
  {
    id: "houston",
    name: "Houston",
    label: "Houston, Texas",
    country: "United States",
    cities: ["Houston", "Pasadena", "Pearland", "League City", "Sugar Land", "The Woodlands", "Conroe", "Baytown", "Missouri City", "Friendswood", "Katy", "Humble", "Spring", "Tomball", "Atascocita", "Channelview", "Deer Park", "La Porte", "Stafford", "Bellaire", "Webster", "Alvin"],
  },
  {
    id: "san-antonio",
    name: "San Antonio",
    label: "San Antonio, Texas",
    country: "United States",
    cities: ["San Antonio", "New Braunfels", "Boerne", "Schertz", "Cibolo", "Converse", "Universal City", "Live Oak", "Selma", "Helotes", "Fair Oaks Ranch", "Leon Valley", "Alamo Heights", "Windcrest", "Floresville", "Seguin", "Bulverde", "Canyon Lake"],
  },
  {
    id: "las-vegas",
    name: "Las Vegas",
    label: "Las Vegas, Nevada",
    country: "United States",
    cities: ["Las Vegas", "Henderson", "North Las Vegas", "Boulder City", "Enterprise", "Spring Valley", "Paradise", "Summerlin South", "Sunrise Manor", "Winchester", "Whitney", "Pahrump"],
  },
  {
    id: "detroit",
    name: "Detroit",
    label: "Detroit, Michigan",
    country: "United States",
    cities: ["Detroit", "Warren", "Sterling Heights", "Livonia", "Dearborn", "Troy", "Westland", "Farmington Hills", "Rochester Hills", "Southfield", "Taylor", "Pontiac", "Royal Oak", "Novi", "St. Clair Shores", "Roseville", "Ferndale", "Birmingham", "Auburn Hills", "Canton", "Plymouth", "Clinton Township", "Shelby Township"],
  },
  {
    id: "san-juan",
    name: "San Juan",
    label: "San Juan, Puerto Rico",
    country: "Puerto Rico",
    cities: ["San Juan", "Bayamón", "Carolina", "Caguas", "Guaynabo", "Toa Baja", "Toa Alta", "Dorado", "Trujillo Alto", "Canóvanas", "Río Grande", "Gurabo", "Vega Baja", "Catano", "Loíza", "Juncos"],
  },
  {
    // Build -508 (2027-01-02): "Leatherhead" appended at the
    // end of this list — the Surrey town goes under London
    // (Jeff approved 2026-12-17 and re-ruled 2027-01-02), so
    // a Leatherhead sign-up files to London alongside Epsom,
    // Woking and Sutton.
    // Build -88 (2026-11-02): London is ONE market (Jeff's ruling);
    // this typed list is its full neighbourhood + surrounding-towns
    // set — the race districts (Shoreditch/Spitalfields, Borough–
    // Bankside, Brixton, Dalston–Hackney Central–Stoke Newington,
    // Angel/Islington), the Tier 2/3 areas, the other inner areas,
    // and the surrounding towns. Every entry files to market
    // london via resolveTypedCity, and the same list feeds the
    // claim/join area picker: a London creator's home city stays
    // London and the picked entry is preserved as their area.
    id: "london",
    name: "London",
    label: "London, United Kingdom",
    country: "United Kingdom",
    // Build -89: currency-by-market. London creators set, see,
    // and are paid against GBP: £40 paid floor (US markets: $50).
    // No FX conversion anywhere — stored amounts are denominated
    // in the creator's home-market currency.
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["London", "Shoreditch", "Spitalfields", "Borough", "Bankside", "Brixton", "Dalston", "Hackney Central", "Stoke Newington", "Angel", "Islington", "Peckham", "Camden Town", "Tooting", "Greenwich", "Clapham", "Soho", "Covent Garden", "Notting Hill", "Fitzrovia", "Marylebone", "Walthamstow", "Hackney", "Whitechapel", "Bethnal Green", "Hoxton", "Clerkenwell", "Bloomsbury", "Westminster", "Kensington", "Chelsea", "Hammersmith", "Fulham", "Battersea", "Wandsworth", "Putney", "Wimbledon", "Hampstead", "Highgate", "Kilburn", "Willesden", "Acton", "Chiswick", "Dulwich", "Herne Hill", "Streatham", "Balham", "Lewisham", "Deptford", "Stratford", "Isle of Dogs", "Tottenham", "Haringey", "Barnes", "Bermondsey", "Kennington", "Vauxhall", "Stockwell", "Camberwell", "Walworth", "Rotherhithe", "Bow", "Clapton", "Hackney Wick", "Leyton", "Leytonstone", "Forest Gate", "East Ham", "Barking", "Wood Green", "Finsbury Park", "Kentish Town", "West Hampstead", "Golders Green", "Hendon", "Finchley", "Muswell Hill", "Crouch End", "Stamford Hill", "Seven Sisters", "Southgate", "Chingford", "Blackheath", "Brockley", "Forest Hill", "Sydenham", "Crystal Palace", "East Dulwich", "Catford", "Eltham", "Woolwich", "Twickenham", "Kew", "Brentford", "Southall", "Ruislip", "Pinner", "Stanmore", "Edgware", "Barnet", "Mitcham", "Morden", "Croydon", "Bromley", "Romford", "Ilford", "Enfield", "Harrow", "Wembley", "Ealing", "Kingston upon Thames", "Richmond upon Thames", "Hounslow", "Uxbridge", "Watford", "Dartford", "Sutton", "St Albans", "Woking", "Slough", "Beckenham", "Orpington", "Hornchurch", "Dagenham", "Edmonton", "Epsom", "Leatherhead"],
  },
  {
    id: "manchester",
    name: "Manchester",
    label: "Manchester, United Kingdom",
    country: "United Kingdom",
    // Build -118: Manchester carries the identical GBP override
    // as London (Build -89) — every UK market prices in pounds:
    // £40 paid floor, GBP founding book (planBookFor("GBP")).
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Manchester", "Salford", "Stockport", "Bolton", "Bury", "Oldham", "Rochdale", "Altrincham", "Sale", "Stretford", "Ashton-under-Lyne", "Wigan", "Eccles", "Prestwich", "Middleton", "Hyde", "Stalybridge", "Wilmslow", "Macclesfield", "Denton"],
  },
  {
    // Build -259 (Jeff, 2026-11-26): Edinburgh joins the roster
    // as a founding market only, roster-only like San Francisco
    // (Build -253) and Calgary (Build -252): it starts NOT live
    // like every unlaunched market — founding sign-ups only.
    // Edinburgh carries the identical GBP override as London
    // (Build -89) and Manchester (Build -118) — every UK market
    // prices in pounds: £40 paid floor, GBP founding book
    // (planBookFor("GBP")).
    id: "edinburgh",
    name: "Edinburgh",
    label: "Edinburgh, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Edinburgh", "Musselburgh", "Dalkeith", "Bonnyrigg", "Loanhead", "Penicuik", "Gorebridge", "Tranent", "Prestonpans", "Haddington", "North Berwick", "Dunbar", "Livingston", "Broxburn", "Bathgate", "Linlithgow", "Whitburn", "Armadale", "South Queensferry", "Kirkliston", "Ratho", "Currie", "Balerno", "East Calder", "Mid Calder", "Falkirk"],
  },
  {
    // Build -259 (Jeff, 2026-11-26): Belfast joins the roster
    // as a founding market only, roster-only like San Francisco
    // (Build -253) and Calgary (Build -252): it starts NOT live
    // like every unlaunched market — founding sign-ups only.
    // Belfast carries the identical GBP override as London
    // (Build -89) and Manchester (Build -118) — every UK market
    // prices in pounds: £40 paid floor, GBP founding book
    // (planBookFor("GBP")). NAMING TIE, BY DESIGN: "Belfast"
    // already sits in the Christchurch (New Zealand) market's
    // city list below as the Christchurch suburb, and it stays
    // there untouched — a typed "Belfast" is a two-market tie
    // broken by the country hint in resolveTypedCity, the same
    // designed outcome as Wellington/London in the header notes
    // above (United Kingdom picks this market, New Zealand
    // picks Christchurch).
    // NORTHERN IRELAND-WIDE (Build -456 correction, Jeff,
    // 2026-12-19): Belfast is the market for ALL of Northern
    // Ireland — NI folds INTO Belfast, never into Dublin.
    // Build -455 briefly folded the island the other way
    // (Belfast removed, NI under Dublin); Jeff corrected it
    // the same morning ("Belfast should be Northern Ireland.
    // All of it."). The city list is now the whole of NI: the
    // original Belfast metro above plus Derry/Londonderry,
    // Newry, Armagh, Coleraine, Ballymena, Portadown,
    // Craigavon, Omagh, Enniskillen and the remaining NI
    // towns (the same NI set -455 had placed in Dublin's
    // list). Country stays United Kingdom, currency GBP.
    id: "belfast",
    name: "Belfast",
    label: "Belfast, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Belfast", "Derry", "Londonderry", "Lisburn", "Newtownabbey", "Bangor", "Newtownards", "Holywood", "Carrickfergus", "Antrim", "Ballyclare", "Dundonald", "Castlereagh", "Carryduff", "Glengormley", "Jordanstown", "Whiteabbey", "Greenisland", "Dunmurry", "Hillsborough", "Crumlin", "Templepatrick", "Randalstown", "Larne", "Comber", "Donaghadee", "Saintfield", "Moira", "Dromore", "Newry", "Armagh", "Coleraine", "Ballymena", "Portadown", "Craigavon", "Omagh", "Enniskillen", "Cookstown", "Dungannon", "Strabane", "Limavady", "Downpatrick", "Ballymoney", "Banbridge"],
  },
  {
    // Build -259 (Jeff, 2026-11-26): Birmingham UK joins the
    // roster as a founding market only, roster-only like San
    // Francisco (Build -253) and Calgary (Build -252): it
    // starts NOT live like every unlaunched market — founding
    // sign-ups only. Birmingham carries the identical GBP
    // override as London (Build -89) and Manchester
    // (Build -118) — every UK market prices in pounds: £40
    // paid floor, GBP founding book (planBookFor("GBP")).
    // NAMING, BY DESIGN: the id is "birmingham-uk" (NOT
    // "birmingham") so this market is distinct; the name stays
    // "Birmingham" (the claim-link market string and picker
    // value) while the label "Birmingham, United Kingdom" is
    // what the invite screen shows, keeping it unambiguous vs
    // Birmingham, Alabama. "Birmingham" also sits in Detroit's
    // city list as the Michigan suburb, and it stays there
    // untouched — the tie is by design, broken by the
    // country/state hint in resolveTypedCity.
    // Build -491 (Jeff, ordered 2026-12-24): the market is
    // RENAMED "West Midlands" — Jeff's call to run the bigger
    // metro area instead of Birmingham alone. The id stays
    // "birmingham-uk" (ids never move); the name (claim-link
    // market string and picker value) becomes "West Midlands"
    // and the label "West Midlands, United Kingdom". The old
    // name folds in MARKET_NAME_ALIASES ("Birmingham" ->
    // "West Midlands"), the Hampton Roads / Port Elizabeth
    // pattern, so stored records carrying market "Birmingham"
    // and every claim link already sent keep landing on this
    // market untouched. "Birmingham" stays FIRST in the city
    // list — it is still the anchor city and a typed
    // "Birmingham" with a UK hint files here exactly as
    // before. Shrewsbury and Telford (Shropshire) join the
    // city list: two Shrewsbury sign-ups sat "Not listed yet"
    // because Shrewsbury was in no market's footprint; a
    // typed "Shrewsbury" now files here. The roster count is
    // unchanged (150) and the market stays NOT live.
    id: "birmingham-uk",
    name: "West Midlands",
    label: "West Midlands, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Birmingham", "Solihull", "Wolverhampton", "Dudley", "Walsall", "West Bromwich", "Sutton Coldfield", "Smethwick", "Oldbury", "Halesowen", "Stourbridge", "Tipton", "Wednesbury", "Bilston", "Willenhall", "Brierley Hill", "Bromsgrove", "Redditch", "Tamworth", "Lichfield", "Cannock", "Kidderminster", "Coventry", "Nuneaton", "Warwick", "Leamington Spa", "Telford", "Shrewsbury"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Leeds joins the roster
    // as a founding market on Jeff's England hyper-focus
    // order, first of the eight England adds in this build
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. Leeds
    // carries the identical GBP override as London
    // (Build -89) and Manchester (Build -118) — every UK
    // market prices in pounds: £40 paid floor, GBP founding
    // book (planBookFor("GBP")). The city list is the
    // genuine Leeds metro: West Yorkshire and its commuter
    // towns. Harvested the same night with a real measured
    // creator cluster (15 creators).
    id: "leeds",
    name: "Leeds",
    label: "Leeds, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Leeds", "Bradford", "Wakefield", "Huddersfield", "Halifax", "Harrogate", "Dewsbury", "Keighley", "Castleford", "Pontefract", "Wetherby", "Otley", "Ilkley", "Batley", "Morley", "Garforth", "Pudsey", "Horsforth", "Rothwell", "Selby"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Liverpool joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Liverpool metro: Merseyside, the Wirral
    // and its commuter towns. Harvested the same night
    // (9 creators). NAMING TIES, BY DESIGN: "Liverpool"
    // also sits in Sydney's city list (the Sydney suburb),
    // "Birkenhead" also sits in Auckland's list (the
    // Auckland suburb), and "Chester" also sits in
    // Richmond's and Philadelphia's lists (Chester, VA
    // and Chester, PA); all stay untouched — the country
    // hint in resolveTypedCity breaks each tie, the same
    // designed outcome as Belfast and Wellington.
    id: "liverpool",
    name: "Liverpool",
    label: "Liverpool, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Liverpool", "Birkenhead", "Southport", "St Helens", "Bootle", "Wallasey", "Prescot", "Kirkby", "Huyton", "Crosby", "Formby", "Maghull", "Widnes", "Runcorn", "Ellesmere Port", "Chester"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Bristol joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Bristol metro and its commuter towns.
    // Harvested the same night (6 creators). BATH, BY
    // DESIGN: Bath sits in this list, not in a market of
    // its own — Bath is Bristol's genuine commuter metro
    // (the Build -52 rule: a city inside a market's area
    // files into that market), and tonight's standalone
    // Bath harvest was a single record. NAMING TIE, BY
    // DESIGN: "Clevedon" also sits in Auckland's city
    // list (Clevedon, New Zealand) and stays untouched;
    // the country hint breaks the tie.
    id: "bristol",
    name: "Bristol",
    label: "Bristol, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Bristol", "Bath", "Weston-super-Mare", "Yate", "Kingswood", "Filton", "Bradley Stoke", "Portishead", "Clevedon", "Nailsea", "Keynsham", "Thornbury", "Chippenham", "Chipping Sodbury", "Emersons Green", "Long Ashton", "Midsomer Norton", "Radstock"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Sheffield joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Sheffield metro: South Yorkshire and
    // its commuter towns. Harvested the same night
    // (11 creators). NAMING TIE, BY DESIGN: "Doncaster"
    // also sits in Melbourne's city list (the Melbourne
    // suburb) and stays untouched; the country hint in
    // resolveTypedCity breaks the tie.
    id: "sheffield",
    name: "Sheffield",
    label: "Sheffield, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Sheffield", "Rotherham", "Doncaster", "Barnsley", "Chesterfield", "Worksop", "Dronfield", "Stocksbridge", "Penistone", "Wath upon Dearne", "Mexborough", "Conisbrough", "Dinnington", "Kiveton Park", "Eckington", "Killamarsh", "Chapeltown"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Newcastle joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Newcastle metro: Tyneside and its
    // commuter towns. Harvested the same night
    // (10 creators). NAMING: the market name is
    // "Newcastle" (the claim-link market string and
    // picker value); the city list leads with "Newcastle
    // upon Tyne" and also carries "Newcastle", so both
    // typed forms file here. Checked against the full
    // roster per the push brief: no other market's list
    // contains either string (there is no Newcastle in
    // the Australian or US market data), so there is no
    // namesake tie to break.
    id: "newcastle",
    name: "Newcastle",
    label: "Newcastle, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Newcastle upon Tyne", "Newcastle", "Gateshead", "North Shields", "South Shields", "Tynemouth", "Whitley Bay", "Wallsend", "Jarrow", "Hebburn", "Blaydon", "Cramlington", "Blyth", "Ashington", "Morpeth", "Ponteland", "Killingworth", "Longbenton", "Gosforth"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Brighton joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Brighton metro: Brighton and Hove and
    // its Sussex commuter towns. Harvested the same night
    // (8 creators). NAMING TIE, BY DESIGN: "Brighton"
    // also sits in Denver's city list (Brighton,
    // Colorado) and in Melbourne's list (Brighton,
    // Victoria); both stay untouched — the country hint
    // in resolveTypedCity breaks the tie.
    id: "brighton",
    name: "Brighton",
    label: "Brighton, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Brighton", "Hove", "Worthing", "Lewes", "Shoreham-by-Sea", "Portslade", "Peacehaven", "Newhaven", "Saltdean", "Rottingdean", "Lancing", "Steyning", "Henfield", "Hassocks", "Burgess Hill", "Haywards Heath", "Southwick", "Fishersgate"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Nottingham joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Nottingham metro and its commuter
    // towns. Harvested the same night (2 creators).
    id: "nottingham",
    name: "Nottingham",
    label: "Nottingham, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Nottingham", "Beeston", "West Bridgford", "Arnold", "Carlton", "Hucknall", "Ilkeston", "Long Eaton", "Stapleford", "Eastwood", "Kimberley", "Bulwell", "Clifton", "Gedling", "Mapperley", "Sherwood", "Nuthall", "Bingham", "Radcliffe on Trent"],
  },
  {
    // Build -418 (Jeff, 2026-12-15): Oxford joins the
    // roster as a founding market in the England batch
    // (see the header note). It starts NOT live like every
    // unlaunched market — founding sign-ups only. The
    // identical GBP override as London and Manchester:
    // £40 paid floor, GBP founding book. The city list is
    // the genuine Oxford metro: the city and its
    // Oxfordshire commuter towns. Tonight's Oxford
    // harvest was thin (1 creator); the market stands up
    // with the batch because Oxford is a real England
    // push city and a market the music side already
    // targets. NAMING TIES, BY DESIGN: "Oxford" also
    // sits in Christchurch's city list (Oxford, New
    // Zealand) and "Woodstock" also sits in Atlanta's
    // list (Woodstock, Georgia); both stay untouched —
    // the country hint breaks each tie. "Kennington" is
    // NOT in this list: it is a London district and stays
    // London's alone.
    id: "oxford",
    name: "Oxford",
    label: "Oxford, United Kingdom",
    country: "United Kingdom",
    currency: "GBP",
    currencySymbol: "£",
    paidFloor: 40,
    cities: ["Oxford", "Abingdon", "Didcot", "Witney", "Bicester", "Kidlington", "Wheatley", "Thame", "Wallingford", "Wantage", "Carterton", "Eynsham", "Woodstock", "Botley", "Cowley", "Headington", "Summertown"],
  },
  {
    // Build -127 (Jeff, 2026-11-04): Dublin joins the roster in
    // the expansion wave ("whatever it takes... i want all of
    // it... just go"). Dublin is ONE market: the city plus its
    // commuter belt (Swords, Tallaght, Blanchardstown, the
    // Dún Laoghaire coast, Bray/Greystones, and the Kildare and
    // Meath commuter towns). Dublin carries the EUR currency
    // override in the London shape (Build -89 pattern): €45
    // paid floor. Build -128 the same day added the EUR
    // founding book (EUR_PLANS below), so Dublin prices from
    // its own book; money is still Recorded-class only — no
    // Stripe prices exist for the EUR book. No market is live
    // for money (Jeff,
    // 2026-11-03): Dublin starts NOT live like every unlaunched
    // market — founding sign-ups only.
    // REPUBLIC-WIDE LIST (Build -456 correction, Jeff,
    // 2026-12-19): the city list covers the Republic of
    // Ireland — the original Dublin metro plus the Republic's
    // cities and towns (Cork, Galway, Limerick, Waterford,
    // Kilkenny and the rest, which previously resolved to
    // "Not listed yet"). Northern Ireland is NOT in this
    // market: NI is the Belfast market (United Kingdom, GBP).
    // Build -455 briefly put the whole island here; Jeff
    // corrected it the same morning. NAMING TIES, BY DESIGN:
    // "Athlone" also sits in Cape Town's list (the Cape Town
    // suburb), "Wexford" in Pittsburgh's and "Dundalk" in
    // Baltimore's; the country hint in resolveTypedCity
    // breaks each tie.
    id: "dublin",
    name: "Dublin",
    label: "Dublin, Ireland",
    country: "Ireland",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Dublin", "Swords", "Tallaght", "Blanchardstown", "Dún Laoghaire", "Dundrum", "Blackrock", "Sandyford", "Lucan", "Clondalkin", "Ballyfermot", "Finglas", "Howth", "Malahide", "Rathfarnham", "Bray", "Greystones", "Naas", "Celbridge", "Leixlip", "Maynooth", "Skerries", "Balbriggan", "Cork", "Galway", "Limerick", "Waterford", "Kilkenny", "Drogheda", "Dundalk", "Athlone", "Sligo", "Ennis", "Tralee", "Wexford", "Carlow", "Letterkenny", "Castlebar", "Tullamore", "Portlaoise", "Mullingar", "Clonmel", "Killarney"],
  },
  {
    // Build -127 (Jeff, 2026-11-04): Amsterdam, Copenhagen and
    // Mexico City join the roster in the same expansion wave as
    // Dublin (Jeff's ruling the same day: every candidate city
    // is in, ranked by speed to sign-ups only). Each is ONE
    // market containing its metro and commuter towns, the
    // London pattern. Currency overrides mirror the London
    // shape: Amsterdam EUR with a €45 floor; Copenhagen DKK
    // with a kr 300 floor (Denmark is not in the euro — the
    // floor is the $50 canon at a clean local point); Mexico
    // City MXN with a $900 floor (same clean-point pattern).
    // Build -128 the same day added the EUR, DKK and MXN
    // founding books (below), so all three price from their
    // own books; money stays Recorded-class only — no Stripe
    // prices exist for these books. All three start NOT live
    // like every unlaunched market — founding sign-ups only,
    // payment gates untouched. The roster is 45 markets in 13
    // countries.
    id: "amsterdam",
    name: "Amsterdam",
    label: "Amsterdam, Netherlands",
    country: "Netherlands",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Amsterdam", "Amstelveen", "Diemen", "Ouder-Amstel", "Zaandam", "Haarlem", "Hoofddorp", "Almere", "Purmerend", "Aalsmeer", "Uithoorn", "Badhoevedorp", "Weesp", "Muiden", "Naarden", "Bussum", "Hilversum"],
  },
  {
    id: "copenhagen",
    name: "Copenhagen",
    label: "Copenhagen, Denmark",
    country: "Denmark",
    currency: "DKK",
    currencySymbol: "kr",
    paidFloor: 300,
    cities: ["Copenhagen", "Frederiksberg", "Gentofte", "Hellerup", "Charlottenlund", "Lyngby", "Gladsaxe", "Søborg", "Herlev", "Ballerup", "Rødovre", "Hvidovre", "Tårnby", "Kastrup", "Dragør", "Albertslund", "Ishøj", "Vallensbæk", "Brøndby", "Høje-Taastrup", "Roskilde", "Køge"],
  },
  {
    // Build -508 (Jeff, 2027-01-02): Oslo joins the roster
    // under the create-the-city rule — a ready creator is
    // based in Oslo and waiting, so the market is created
    // (listed, inviting, NOT live) and her record is set
    // to it after this deploy. Oslo is the roster's first
    // Norway market and carries the local-currency shape
    // (Build -338, Jeff: "All should do local currency"):
    // NOK, symbol kr (the symbol the DKK book also uses),
    // paid floor kr 500 — the standard $50 floor at the
    // krone rate, in line with the €45 / R850 floors. The
    // NOK founding book (NOK_PLANS, below) mirrors the USD
    // book at the same rate. The city list is the genuine
    // greater Oslo commuter belt, checked programmatically
    // against every other market's city list: ZERO
    // overlap. Oslo starts NOT live like every unlaunched
    // market.
    id: "oslo",
    name: "Oslo",
    label: "Oslo, Norway",
    country: "Norway",
    currency: "NOK",
    currencySymbol: "kr",
    paidFloor: 500,
    cities: ["Oslo", "Asker", "Bærum", "Sandvika", "Lillestrøm", "Lørenskog", "Kolbotn", "Ski", "Ås", "Drammen", "Jessheim", "Drøbak", "Nesodden", "Nittedal", "Rælingen", "Oppegård", "Langhus", "Kjeller", "Strømmen", "Fjellhamar"],
  },
  {
    id: "mexico-city",
    name: "Mexico City",
    label: "Mexico City, Mexico",
    country: "Mexico",
    currency: "MXN",
    currencySymbol: "$",
    paidFloor: 900,
    cities: ["Mexico City", "Ciudad de México", "CDMX", "Coyoacán", "Tlalpan", "Benito Juárez", "Miguel Hidalgo", "Cuauhtémoc", "Álvaro Obregón", "Azcapotzalco", "Iztapalapa", "Gustavo A. Madero", "Xochimilco", "Tláhuac", "Magdalena Contreras", "Cuajimalpa", "Ecatepec", "Naucalpan", "Tlalnepantla", "Nezahualcóyotl", "Chimalhuacán", "Coacalco", "Cuautitlán Izcalli", "Atizapán de Zaragoza", "Tultitlán", "Huixquilucan", "Tecámac"],
  },
  {
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Dubai carried no currency override until
    // this build — Jeff ruled on 2026-12-12 and this build
    // wires it: Dubai now prices from the AED book: AED
    // currency, AED symbol, AED 180 paid floor, AED_PLANS
    // founding book (see below). Money stays Recorded-class
    // only — no Stripe prices exist for the AED book and
    // none may be created from it. Like every unlaunched
    // market Dubai starts NOT live (the live-flag default
    // lives in router.js): it files and counts, it does not
    // launch itself.
    id: "dubai",
    name: "Dubai",
    label: "Dubai, United Arab Emirates",
    country: "United Arab Emirates",
    currency: "AED",
    currencySymbol: "AED",
    paidFloor: 180,
    cities: ["Dubai", "Sharjah", "Ajman"],
  },
  {
    // Build -400 (Jeff, 2026-12-15): Singapore joins the
    // roster as a founding market, placed right after Dubai
    // among the international markets, restored verbatim
    // from its original entry: a city-state single-city
    // list, NO currency/currencySymbol/paidFloor fields
    // (the standard USD book and $50 floor apply).
    // Build -401 (Jeff, 2026-12-15): Singapore prices in
    // SGD from its own founding book — Jeff set the tiers
    // himself as clean local numbers (S$250/S$450/S$900,
    // not an FX conversion): SGD currency, S$ symbol, the
    // SGD_PLANS founding book (see below), and a S$65 paid
    // floor (the $50 canon at a clean local point, USD/SGD
    // ~1.29). Money stays Recorded-class only — no Stripe
    // prices exist for the SGD book and none may be
    // created from it.
    id: "singapore",
    name: "Singapore",
    label: "Singapore",
    country: "Singapore",
    currency: "SGD",
    currencySymbol: "S$",
    paidFloor: 65,
    cities: ["Singapore"],
  },
  {
    // Build -497 (Jeff, 2026-12-28): Malta joins the
    // roster as a founding market under Jeff's
    // create-the-city rule — a ready creator (Baghada
    // Mohammed, @baghada_) is based in Malta, so the
    // market is created and he is set to it. Placed
    // right after Singapore among the international
    // markets. Malta is a NEW country in the roster:
    // one country market carrying its principal towns.
    // Malta carries the EUR override in the Dublin
    // shape (Build -127 pattern): EUR currency, €
    // symbol, €45 paid floor, and the existing
    // EUR_PLANS founding book (PLAN_BOOK below), so
    // Malta prices from the EUR book. Money stays
    // Recorded-class only — no Stripe prices exist
    // for the EUR book and none may be created from
    // it. Every city name was checked programmatically
    // against every other market's name and city list
    // with ZERO overlap. Like every unlaunched market
    // Malta starts NOT live (the live-flag default
    // lives in router.js): it files and counts, it
    // does not launch itself.
    id: "malta",
    name: "Malta",
    label: "Malta",
    country: "Malta",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Valletta", "Sliema", "St Julian's", "Birkirkara", "Mosta", "Qormi", "Żabbar", "Żejtun", "San Ġwann", "Attard"],
  },
  {
    // Build -498 (Jeff, 2026-12-28): Mauritania joins
    // the roster as a founding market under Jeff's
    // create-the-city rule — a ready creator (Ahmed
    // Chadhily, @ahmedchadhily) is based in Nouakchott,
    // so the market is created and his claim link files
    // him under it. Placed right after Malta among the
    // international markets. Mauritania is a NEW
    // country in the roster: one country market
    // carrying its principal cities. Mauritania
    // carries the MRU override in the Doha shape
    // (Build -468 pattern): MRU currency and symbol,
    // 1,950 paid floor, and the new MRU_PLANS founding
    // book (PLAN_BOOK below), so Mauritania prices
    // from the MRU book. Money stays Recorded-class
    // only — no Stripe prices exist for the MRU book
    // and none may be created from it. Every city name
    // was checked programmatically against every other
    // market's name and city list with ZERO overlap.
    // Like every unlaunched market Mauritania starts
    // NOT live (the live-flag default lives in
    // router.js): it files and counts, it does not
    // launch itself.
    id: "mauritania",
    name: "Mauritania",
    label: "Mauritania",
    country: "Mauritania",
    currency: "MRU",
    currencySymbol: "MRU",
    paidFloor: 1950,
    cities: ["Nouakchott", "Nouadhibou", "Rosso", "Kaédi", "Kaedi", "Kiffa", "Néma", "Nema", "Atar", "Zouérat", "Zouerat"],
  },
  {
    // Build -499 (Jeff, 2026-12-28): Croatia joins the
    // roster as a founding market — Jeff opened the
    // doors to Slovenia and Croatia (listed, inviting,
    // NOT live). Placed right after Mauritania among
    // the international markets. Croatia is a NEW
    // country in the roster: one country market
    // carrying its principal cities. Croatia carries
    // the EUR override in the Dublin shape (Build
    // -127 pattern): EUR currency, € symbol, €45 paid
    // floor, and the existing EUR_PLANS founding book
    // (PLAN_BOOK below), so Croatia prices from the
    // EUR book. Money stays Recorded-class only — no
    // Stripe prices exist for the EUR book and none
    // may be created from it. Every city name was
    // checked programmatically against every other
    // market's name and city list with ZERO overlap.
    // Like every unlaunched market Croatia starts NOT
    // live (the live-flag default lives in router.js):
    // it files and counts, it does not launch itself.
    id: "croatia",
    name: "Croatia",
    label: "Croatia",
    country: "Croatia",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Zagreb", "Split", "Dubrovnik", "Rijeka", "Zadar", "Osijek", "Pula", "Varaždin", "Varazdin"],
  },
  {
    // Build -499 (Jeff, 2026-12-28): Slovenia joins
    // the roster as a founding market, the second half
    // of Jeff's Slovenia + Croatia opening (listed,
    // inviting, NOT live). Placed right after Croatia
    // among the international markets. Slovenia is a
    // NEW country in the roster: one country market
    // carrying its principal cities. Slovenia carries
    // the EUR override in the Dublin shape (Build -127
    // pattern): EUR currency, € symbol, €45 paid
    // floor, and the existing EUR_PLANS founding book
    // (PLAN_BOOK below), so Slovenia prices from the
    // EUR book. Money stays Recorded-class only — no
    // Stripe prices exist for the EUR book and none
    // may be created from it. Every city name was
    // checked programmatically against every other
    // market's name and city list with ZERO overlap.
    // Like every unlaunched market Slovenia starts
    // NOT live (the live-flag default lives in
    // router.js): it files and counts, it does not
    // launch itself.
    id: "slovenia",
    name: "Slovenia",
    label: "Slovenia",
    country: "Slovenia",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Ljubljana", "Maribor", "Kranj", "Celje", "Koper", "Novo Mesto", "Velenje", "Bled"],
  },
  {
    // Build -425 (Jeff, 2026-12-16): Manila joins the
    // roster as a founding market under Jeff's ruling
    // that a city a creator fills in gets its metro
    // added — a pending creator typed Pasig, a Metro
    // Manila city in no market's footprint, and sat in
    // "Not listed yet". Placed right after Singapore
    // among the Asia-Pacific markets. The entry is the
    // no-override international shape (San Juan; the
    // Build -318 South Africa entries): NO currency/
    // currencySymbol/paidFloor fields, so the standard
    // USD founding book ($199/$349/$699) and the $50
    // paid floor apply until Jeff rules a peso book.
    // The city list is Metro Manila exactly: the City
    // of Manila plus the metro's sixteen other cities
    // and its one municipality (Pateros). One
    // deliberate shared name: "San Juan" is a Metro
    // Manila city and the Puerto Rico market's name —
    // a bare typed "San Juan" ties by design (the
    // Columbus "London" pattern) and the country hint
    // breaks the tie; every other name in this list
    // was checked programmatically against every other
    // market's name and city list with ZERO overlap.
    // Like every unlaunched market Manila starts NOT
    // live (the live-flag default lives in router.js):
    // it files and counts, it does not launch itself.
    // The roster is 87 markets across 22 countries.
    id: "manila",
    name: "Manila",
    label: "Manila, Philippines",
    country: "Philippines",
    cities: ["Manila", "Quezon City", "Caloocan", "Las Piñas", "Makati", "Mandaluyong", "Marikina", "Muntinlupa", "Navotas", "Parañaque", "Pasay", "Pasig", "San Juan", "Taguig", "Valenzuela", "Malabon", "Pateros"],
  },
  {
    // Build -460 (Jeff, 2026-12-19): the eight India
    // founding markets join the roster, placed right
    // after Manila among the Asia-Pacific markets. Each
    // is ONE market containing its metro and commuter
    // towns, the London pattern. All eight carry the INR
    // override: INR currency, ₹ symbol, ₹4,500 paid
    // floor (the $50 canon at the clean local point,
    // USD/INR ~92.4), INR_PLANS founding book (see
    // below). Money stays Recorded-class only — no
    // Stripe prices exist for the INR book and none may
    // be created from it; India billing runs on local
    // rails when a market goes live. All eight start
    // NOT live (the live-flag default lives in
    // router.js): they file and count, they do not
    // launch themselves. Delhi's list is the National
    // Capital Region exactly as the 2026-12-19 harvest
    // bench defined it (Delhi + Noida, Greater Noida,
    // Gurugram/Gurgaon, Ghaziabad, Faridabad,
    // Bahadurgarh); Mumbai's is the Mumbai Metropolitan
    // Region the same way (Mumbai + Thane, Navi Mumbai,
    // Kalyan and the MMR towns). NAMING: the market
    // names are "Delhi", "Mumbai", "Bengaluru",
    // "Hyderabad", "Chennai", "Kolkata", "Pune",
    // "Ahmedabad" (the claim-link market strings and
    // picker values); "Bangalore" sits in Bengaluru's
    // city list as the same city's other name, the
    // Newcastle upon Tyne pattern. Every name in all
    // eight lists was checked programmatically against
    // every other market's name and city list with ZERO
    // overlap.
    id: "delhi",
    name: "Delhi",
    label: "Delhi, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Delhi", "New Delhi", "Noida", "Greater Noida", "Gurugram", "Gurgaon", "Ghaziabad", "Faridabad", "Bahadurgarh"],
  },
  {
    id: "mumbai",
    name: "Mumbai",
    label: "Mumbai, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Mumbai", "Thane", "Navi Mumbai", "Kalyan", "Dombivli", "Mira-Bhayandar", "Vasai", "Virar", "Ulhasnagar", "Bhiwandi", "Panvel"],
  },
  {
    id: "bengaluru",
    name: "Bengaluru",
    label: "Bengaluru, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Bengaluru", "Bangalore", "Whitefield", "Electronic City", "Yelahanka", "Devanahalli", "Hosur", "Sarjapur"],
  },
  {
    id: "hyderabad",
    name: "Hyderabad",
    label: "Hyderabad, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Hyderabad", "Secunderabad", "Medchal", "Kompally", "Shamshabad", "Uppal"],
  },
  {
    id: "chennai",
    name: "Chennai",
    label: "Chennai, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Chennai", "Tambaram", "Avadi", "Ambattur", "Kanchipuram", "Sriperumbudur", "Chengalpattu", "Thiruvallur"],
  },
  {
    id: "kolkata",
    name: "Kolkata",
    label: "Kolkata, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Kolkata", "Howrah", "Bidhannagar", "New Town", "Dum Dum", "Barasat", "Barrackpore", "Serampore"],
  },
  {
    id: "pune",
    name: "Pune",
    label: "Pune, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Pune", "Pimpri-Chinchwad", "Hinjewadi", "Wakad", "Baner", "Kharadi", "Hadapsar", "Aundh"],
  },
  {
    id: "ahmedabad",
    name: "Ahmedabad",
    label: "Ahmedabad, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Ahmedabad", "Gandhinagar", "Sanand", "Kalol", "Bavla"],
  },
  {
    // Build -465 (Jeff, 2026-12-20, same order as the four
    // Canadian markets above): the ten remaining India
    // metros join the roster LAST in this bundle, on Jeff's
    // resequence ("I thought we were looking elsewhere first
    // before adding more there"). They carry the 128-record
    // round-3 bench harvested 2026-12-19 (Jaipur 12, Lucknow
    // 18, Surat 12, Indore 20, Kochi 14, Chandigarh 17,
    // Nagpur 8, Coimbatore 5, Bhubaneswar 7, Guwahati 15) —
    // bench-only until now because the markets were not
    // listed. Each is ONE market with its genuine metro
    // list, in the exact Build -460 shape of the first
    // eight: country India, currency INR, symbol ₹,
    // paidFloor ₹4,500, pricing from Jeff's INR_PLANS
    // founding book (₹4,999 / ₹9,999 / ₹19,999, ₹2,000
    // founding credit, month to month, creators keep 97%).
    // Shared-name discipline run programmatically against
    // every other market's name and city list: ZERO overlap.
    // All ten start NOT live like every unlaunched market.
    // Listing does NOT lift Jeff's 2026-12-20 India send
    // hold: no India sends until India claims land.
    id: "jaipur",
    name: "Jaipur",
    label: "Jaipur, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Jaipur", "Sanganer", "Amer", "Bagru", "Chomu", "Shahpura", "Bassi", "Kukas", "Kanota", "Achrol"],
  },
  {
    id: "lucknow",
    name: "Lucknow",
    label: "Lucknow, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Lucknow", "Barabanki", "Sitapur", "Unnao", "Mohanlalganj", "Malihabad", "Kakori", "Bakshi Ka Talab", "Chinhat", "Jankipuram"],
  },
  {
    id: "surat",
    name: "Surat",
    label: "Surat, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Surat", "Adajan", "Vesu", "Katargam", "Udhna", "Bardoli", "Navsari", "Kamrej", "Olpad", "Hazira"],
  },
  {
    id: "indore",
    name: "Indore",
    label: "Indore, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Indore", "Dewas", "Pithampur", "Mhow", "Rau", "Sanwer", "Depalpur", "Manglia", "Simrol"],
  },
  {
    id: "kochi",
    name: "Kochi",
    label: "Kochi, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Kochi", "Ernakulam", "Aluva", "Kalamassery", "Thrikkakara", "Kakkanad", "Edappally", "Fort Kochi", "Mattancherry", "Tripunithura", "Angamaly", "Perumbavoor", "North Paravur"],
  },
  {
    id: "chandigarh",
    name: "Chandigarh",
    label: "Chandigarh, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Chandigarh", "Mohali", "Panchkula", "Zirakpur", "Kharar", "New Chandigarh", "Kurali", "Pinjore", "Kalka", "Derabassi"],
  },
  {
    id: "nagpur",
    name: "Nagpur",
    label: "Nagpur, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Nagpur", "Kamptee", "Hingna", "Umred", "Katol", "Ramtek", "Koradi", "Wadi", "Butibori"],
  },
  {
    id: "coimbatore",
    name: "Coimbatore",
    label: "Coimbatore, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Coimbatore", "Peelamedu", "Saravanampatti", "Ganapathy", "Kuniyamuthur", "Perur", "Pollachi", "Mettupalayam", "Sulur", "Annur", "Karumathampatti"],
  },
  {
    id: "bhubaneswar",
    name: "Bhubaneswar",
    label: "Bhubaneswar, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Bhubaneswar", "Cuttack", "Khordha", "Jatani", "Pipili", "Chandaka", "Patia", "Khandagiri"],
  },
  {
    id: "guwahati",
    name: "Guwahati",
    label: "Guwahati, India",
    country: "India",
    currency: "INR",
    currencySymbol: "₹",
    paidFloor: 4500,
    cities: ["Guwahati", "Dispur", "North Guwahati", "Amingaon", "Mirza", "Palasbari", "Jorabat", "Sonapur", "Chandrapur", "Boko"],
  },
  {
    id: "paris",
    name: "Paris",
    label: "Paris, France",
    country: "France",
    // Build -128 (Jeff, 2026-11-04): Paris carries the EUR
    // override like Dublin and Amsterdam — €45 paid floor,
    // EUR_PLANS founding book. Paris shipped in the roster
    // without an override (USD default) until the expansion
    // ruling made currency config part of the market adds.
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Paris", "Saint-Denis", "Boulogne-Billancourt", "Argenteuil", "Montreuil", "Nanterre", "Créteil", "Versailles", "Colombes", "Asnières-sur-Seine", "Aulnay-sous-Bois", "Rueil-Malmaison", "Aubervilliers", "Champigny-sur-Marne", "Issy-les-Moulineaux", "Levallois-Perret", "Noisy-le-Grand", "Neuilly-sur-Seine", "Antony", "Cergy", "Saint-Germain-en-Laye"],
  },
  {
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Barcelona now prices from the EUR book like
    // Dublin, Paris, Amsterdam and Côte d'Azur — Jeff ruled on
    // 2026-12-12 and this build wires it: EUR currency, €45
    // paid floor, EUR_PLANS founding book. The EUR book already
    // existed (Build -128); this is wiring only. Money stays
    // Recorded-class only — no Stripe prices exist for the EUR
    // book and none may be created from it.
    id: "barcelona",
    name: "Barcelona",
    label: "Barcelona, Spain",
    country: "Spain",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Barcelona", "L'Hospitalet de Llobregat", "Badalona", "Terrassa", "Sabadell", "Mataró", "Santa Coloma de Gramenet", "Sant Cugat del Vallès", "Cornellà de Llobregat", "Sant Boi de Llobregat", "Rubí", "Cerdanyola del Vallès", "Esplugues de Llobregat", "Granollers", "El Prat de Llobregat", "Gavà", "Castelldefels", "Viladecans", "Sant Adrià de Besòs"],
  },
  {
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Lisbon now prices from the EUR book like
    // Dublin, Paris, Amsterdam and Côte d'Azur — Jeff ruled on
    // 2026-12-12 and this build wires it: EUR currency, €45
    // paid floor, EUR_PLANS founding book. The EUR book already
    // existed (Build -128); this is wiring only. Money stays
    // Recorded-class only — no Stripe prices exist for the EUR
    // book and none may be created from it.
    id: "lisbon",
    name: "Lisbon",
    label: "Lisbon, Portugal",
    country: "Portugal",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Lisbon", "Amadora", "Oeiras", "Loures", "Cascais", "Sintra", "Almada", "Setúbal", "Barreiro", "Seixal", "Odivelas", "Vila Franca de Xira", "Mafra", "Montijo", "Palmela", "Sesimbra", "Moita", "Alcochete"],
  },
  {
    // Build -268 (Jeff, 2026-12-04: "Let's make it an official
    // market now"): Budapest joins the roster as a founding
    // market under Jeff's standing new-city rule. The first
    // Budapest creator (ginatravellina) claimed her founding
    // spot on 2026-12-02 under "Not listed yet"; the Build
    // -268 refile pass in router.js files her record through
    // the app's own data path (the -207/-265 shape, its
    // market list widened to the three -268 markets). The
    // entry carries the genuine Budapest metro-area city
    // list (the city itself plus the commutable
    // agglomeration towns, accented and unaccented spellings
    // both, since the resolver does not fold diacritics), so
    // a sign-up typing a metro town files into Budapest the
    // same way a Clarksville sign-up files into Nashville.
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Jeff ruled on 2026-12-12 and this build
    // wires it — Budapest now prices from the HUF book:
    // HUF currency, Ft symbol, Ft 17,000 paid floor,
    // HUF_PLANS founding book (see below). Like every unlaunched market
    // Budapest starts NOT live (the live-flag default lives
    // in router.js): it files and counts, it does not launch
    // itself. Hungary joins the country set.
    id: "budapest",
    name: "Budapest",
    label: "Budapest, Hungary",
    country: "Hungary",
    currency: "HUF",
    currencySymbol: "Ft",
    paidFloor: 17000,
    cities: ["Budapest", "Budaörs", "Budaors", "Budakeszi", "Solymár", "Solymar", "Üröm", "Urom", "Pilisvörösvár", "Pilisvorosvar", "Pomáz", "Pomaz", "Szentendre", "Dunakeszi", "Fót", "Fot", "Göd", "God", "Dunaharaszti", "Szigetszentmiklós", "Szigetszentmiklos", "Halásztelek", "Halasztelek", "Diósd", "Diosd", "Érd", "Erd", "Törökbálint", "Torokbalint", "Biatorbágy", "Biatorbagy", "Vecsés", "Vecses", "Gyál", "Gyal", "Pécel", "Pecel", "Csömör", "Csomor", "Kistarcsa", "Gödöllő", "Godollo", "Százhalombatta", "Szazhalombatta", "Vác", "Vac"],
  },
  {
    // Build -268 (Jeff, 2026-12-04): Seoul joins the roster
    // in the same deploy as Budapest and Tokyo. The Seoul
    // and Tokyo send wave's claim-link preflight failed on
    // both cities (invite rendered with no market label, the
    // facts picker read "Not listed yet" — the same failure
    // recorded 2026-11-22, when the site's Seoul and Tokyo
    // founding pages shipped without the app markets behind
    // them). The entry carries the genuine Seoul Capital
    // Area city list (the commutable 수도권 belt). Gwangju
    // is deliberately NOT in the list: the name is shared
    // with the southwestern metropolitan city, and a bare
    // "Gwangju" must not mis-file its people into Seoul.
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Jeff ruled on 2026-12-12 and this build
    // wires it — Seoul now prices from the KRW book: KRW
    // currency, ₩ symbol, ₩65,000 paid floor, KRW_PLANS
    // founding book (see below). Seoul starts NOT live like every
    // unlaunched market: it files and counts, it does not
    // launch itself. South Korea joins the country set.
    id: "seoul",
    name: "Seoul",
    label: "Seoul, South Korea",
    country: "South Korea",
    currency: "KRW",
    currencySymbol: "₩",
    paidFloor: 65000,
    cities: ["Seoul", "서울", "Incheon", "인천", "Suwon", "Seongnam", "Goyang", "Yongin", "Bucheon", "Ansan", "Anyang", "Namyangju", "Hwaseong", "Pyeongtaek", "Uijeongbu", "Siheung", "Paju", "Gimpo", "Gwangmyeong", "Hanam", "Osan", "Yangju", "Icheon", "Guri", "Anseong", "Pocheon", "Dongducheon", "Gwacheon", "Yeoju"],
  },
  {
    // Build -268 (Jeff, 2026-12-04): Tokyo joins the roster
    // in the same deploy as Budapest and Seoul (see the
    // Seoul note above for the failed-preflight history).
    // The entry carries the genuine Greater Tokyo commuter
    // belt city list. Build -338 (Jeff, 2026-12-12: "All
    // should do local currency"): Jeff ruled on 2026-12-12
    // and this build wires it — Tokyo now prices from the
    // JPY book: JPY currency, ¥ symbol, ¥8,000 paid floor,
    // JPY_PLANS founding book (see below). Tokyo starts NOT live
    // like every unlaunched market: it files and counts, it
    // does not launch itself. Japan joins the country set.
    // The roster is 61 markets.
    id: "tokyo",
    name: "Tokyo",
    label: "Tokyo, Japan",
    country: "Japan",
    currency: "JPY",
    currencySymbol: "¥",
    paidFloor: 8000,
    cities: ["Tokyo", "東京", "Yokohama", "Kawasaki", "Chiba", "Saitama", "Sagamihara", "Funabashi", "Kawaguchi", "Hachioji", "Machida", "Tachikawa", "Chofu", "Mitaka", "Musashino", "Ichikawa", "Matsudo", "Kashiwa", "Urayasu", "Yokosuka", "Fujisawa", "Chigasaki", "Yamato", "Atsugi", "Zama", "Nagareyama", "Kamakura"],
  },
  {
    // Build -270 (Jeff, 2026-12-04): Edmonton joins the
    // roster as a founding market under Jeff's standing
    // new-city rule, in the same shape as Build -268. The
    // entry carries the genuine Edmonton capital-region
    // city list (the city itself plus the commutable metro
    // municipalities and counties), so a sign-up typing a
    // metro town files into Edmonton the same way a
    // Clarksville sign-up files into Nashville. One shared
    // name is designed, not a bug: "Edmonton" is also a
    // district in the London market's city list, so a bare
    // typed "Edmonton" ties London/Edmonton and stays
    // unlisted, while the Canada country hint (typed or on
    // the record) resolves it uniquely to Edmonton — the
    // standing resolver shape. Build -286 (Jeff, 2026-12-08,
    // tracker row 102): Edmonton now prices from the CAD
    // book like every other Canadian market (CAD currency,
    // CA$70 floor, CAD_PLANS founding book) — the -270 USD
    // default was an inconsistency the Pattison prep caught.
    // Like every unlaunched market Edmonton
    // starts NOT live (the live-flag default lives in
    // router.js): it files and counts, it does not launch
    // itself. Canada is already in the country set and in
    // COUNTRY_ALIASES, so neither is duplicated here.
    id: "edmonton",
    name: "Edmonton",
    label: "Edmonton, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Edmonton", "St. Albert", "Sherwood Park", "Spruce Grove", "Stony Plain", "Leduc", "Beaumont", "Fort Saskatchewan", "Devon", "Morinville", "Strathcona County", "Parkland County", "Leduc County"],
  },
  {
    // Build -270 (Jeff, 2026-12-04): Winnipeg joins the
    // roster in the same deploy as Edmonton. The entry
    // carries the genuine Winnipeg metro-area city list
    // (the city itself plus the commutable capital-region
    // municipalities), accented and unaccented spellings
    // both for Taché and Île-des-Chênes, since the resolver
    // does not fold diacritics. One shared name is designed:
    // "Springfield" (the Manitoba rural municipality) is
    // also a listed city for Washington DC and Nashville,
    // so a bare typed "Springfield" stays ambiguous and
    // unlisted, while the Canada country hint resolves it
    // uniquely to Winnipeg. Build -286 (Jeff, 2026-12-08,
    // tracker row 102): Winnipeg now prices from the CAD
    // book like every other Canadian market (CAD currency,
    // CA$70 floor, CAD_PLANS founding book) — the -270 USD
    // default was an inconsistency the Pattison prep caught.
    // Winnipeg starts NOT live like every unlaunched
    // market: it files and counts, it does not launch
    // itself. The roster is 63 markets.
    id: "winnipeg",
    name: "Winnipeg",
    label: "Winnipeg, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Winnipeg", "Headingley", "East St. Paul", "West St. Paul", "Oakbank", "Stonewall", "Niverville", "St. Andrews", "Springfield", "Macdonald", "Taché", "Tache", "Ritchot", "Île-des-Chênes", "Ile-des-Chenes", "Île des Chênes", "Ile des Chenes"],
  },
  {
    // Build -271 (Jeff, 2026-12-04): Côte d'Azur joins the
    // roster as a founding market under Jeff's standing
    // add-on-interest rule (a Paris creator showed interest
    // in the Riviera, so the market is added). The entry
    // carries the genuine French Riviera metro list: Nice
    // as the hub plus the commutable coastal and inland
    // towns, with accented and unaccented spellings both
    // for the market name itself, Fréjus and Èze, since the
    // resolver does not fold diacritics. No city name here
    // is shared with another market's list, so every typed
    // metro city resolves uniquely. Money book matches
    // Paris exactly (Build -128): the EUR override, €45
    // paid floor, EUR_PLANS founding book. France is
    // already in the country set and in COUNTRY_ALIASES,
    // so neither is duplicated here. Like every unlaunched
    // market Côte d'Azur starts NOT live (the live-flag
    // default lives in router.js): it files and counts, it
    // does not launch itself. The roster is 64 markets.
    id: "cote-dazur",
    name: "Côte d'Azur",
    label: "Côte d'Azur, France",
    country: "France",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Côte d'Azur", "Cote d'Azur", "Nice", "Cannes", "Antibes", "Juan-les-Pins", "Menton", "Grasse", "Cagnes-sur-Mer", "Saint-Laurent-du-Var", "Villeneuve-Loubet", "Vallauris", "Le Cannet", "Mandelieu-la-Napoule", "Fréjus", "Frejus", "Saint-Raphaël", "Saint-Raphael", "Sainte-Maxime", "Saint-Tropez", "Vence", "Mougins", "Valbonne", "Èze", "Eze", "Beaulieu-sur-Mer", "Villefranche-sur-Mer"],
  },
  {
    // Build -282 (Jeff, 2026-12-07): Myrtle Beach joins the
    // roster as a founding market under Jeff's standing
    // add-on-interest rule (creator Ashley Weller in
    // Pawleys Island showed interest, so the market is
    // added). The entry carries the genuine Grand Strand
    // metro list: Myrtle Beach as the hub plus the
    // commutable coastal and inland towns from North
    // Myrtle Beach down through Pawleys Island and across
    // the state line to the Brunswick County beaches.
    // Two deliberate exclusions, per the -271 discipline
    // that every typed city in a market resolves uniquely:
    // Georgetown is already in Austin's and Toronto's
    // lists, and Little River is already in Christchurch's
    // list, so both are left out here rather than made
    // ambiguous. No other city name here is shared with
    // another market's list, so every typed metro city
    // resolves uniquely. Money book is the standard US
    // founding book (the Fayetteville shape): no currency
    // fields, so the USD default applies with the $50 paid
    // floor. Like every unlaunched market Myrtle Beach
    // starts NOT live (the live-flag default lives in
    // router.js): it files and counts, it does not launch
    // itself. The roster is 65 markets.
    id: "myrtle-beach",
    name: "Myrtle Beach",
    label: "Myrtle Beach, South Carolina",
    country: "United States",
    cities: ["Myrtle Beach", "North Myrtle Beach", "Pawleys Island", "Murrells Inlet", "Surfside Beach", "Garden City", "Conway", "Litchfield Beach", "Socastee", "Carolina Forest", "Cherry Grove", "Atlantic Beach", "Briarcliffe Acres", "Loris", "Aynor", "Longs", "Calabash", "Sunset Beach", "Ocean Isle Beach"],
  },
  {
    // Build -318 (Jeff, 2026-12-11): Cape Town joins the
    // roster as a founding market on Jeff's explicit order,
    // the first of five South Africa founding markets added
    // in this build (Johannesburg, Durban, Pretoria and
    // Stellenbosch follow below). The entry carries the
    // genuine Cape Town metro-area city list: the city
    // itself plus the City of Cape Town suburbs and towns
    // people actually type (the Northern Suburbs, the
    // Southern Suburbs, the Helderberg basin, the Cape
    // Flats, the Atlantic Seaboard, the False Bay coast and
    // the West Coast up to Atlantis), so a sign-up typing a
    // metro town files into Cape Town the same way a
    // Clarksville sign-up files into Nashville. One
    // deliberate exclusion, per the shared-name discipline:
    // Stellenbosch is NOT in this list even though it sits
    // in Cape Town's wider commuter orbit, because it is
    // its own founding market in this same build (below) —
    // a bare typed "Stellenbosch" must resolve uniquely to
    // the Stellenbosch market, never tie with Cape Town.
    // Wellington (the Western Cape town) is likewise left
    // out: the name already files to the Miami and
    // Wellington markets. No other city name here is shared
    // with another market's list, so every typed metro city
    // resolves uniquely. Build -338 (Jeff, 2026-12-12: "All
    // should do local currency"): Jeff ruled on 2026-12-12
    // and this build wires it — Cape Town now prices from
    // the ZAR book: ZAR currency, R symbol, R850 paid
    // floor, ZAR_PLANS founding book (see below). Like
    // every unlaunched market Cape Town starts NOT live
    // (the live-flag default lives in router.js): it files
    // and counts, it does not launch itself. South Africa
    // joins the country set.
    id: "cape-town",
    name: "Cape Town",
    label: "Cape Town, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Cape Town", "Bellville", "Parow", "Goodwood", "Milnerton", "Table View", "Blouberg", "Melkbosstrand", "Durbanville", "Brackenfell", "Kuils River", "Mitchells Plain", "Khayelitsha", "Athlone", "Claremont", "Rondebosch", "Constantia", "Wynberg", "Plumstead", "Tokai", "Hout Bay", "Fish Hoek", "Simon's Town", "Muizenberg", "Noordhoek", "Kommetjie", "Sea Point", "Camps Bay", "Somerset West", "Strand", "Gordon's Bay", "Atlantis"],
  },
  {
    // Build -318 (Jeff, 2026-12-11): Johannesburg joins
    // the roster in the same deploy as Cape Town (see the
    // Cape Town note above for the order). The entry
    // carries the genuine Greater Johannesburg metro-area
    // city list: the city itself plus Sandton, the West
    // Rand, Soweto, Midrand and the commutable East Rand
    // (Ekurhuleni) towns people actually type. Centurion is
    // deliberately NOT in this list: it sits between the
    // two metros but belongs to the Pretoria (City of
    // Tshwane) market below, so the name stays unique to
    // Pretoria. No other city name here is shared with
    // another market's list, so every typed metro city
    // resolves uniquely. Build -338 (Jeff, 2026-12-12:
    // "All should do local currency"): Jeff ruled on
    // 2026-12-12 and this build wires it — Johannesburg
    // now prices from the ZAR book: ZAR currency, R
    // symbol, R850 paid floor, ZAR_PLANS founding book
    // (see below). Johannesburg
    // starts NOT live like every unlaunched market: it
    // files and counts, it does not launch itself.
    id: "johannesburg",
    name: "Johannesburg",
    label: "Johannesburg, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Johannesburg", "Sandton", "Randburg", "Roodepoort", "Soweto", "Alexandra", "Rosebank", "Fourways", "Bryanston", "Midrand", "Edenvale", "Kempton Park", "Germiston", "Benoni", "Boksburg", "Springs", "Brakpan", "Alberton", "Krugersdorp", "Randfontein", "Tembisa", "Daveyton", "Katlehong", "Vosloorus"],
  },
  {
    // Build -318 (Jeff, 2026-12-11): Durban joins the
    // roster in the same deploy as Cape Town (see the Cape
    // Town note above for the order). The entry carries the
    // genuine Durban metro-area city list: the city itself
    // plus the eThekwini suburbs and towns people actually
    // type (the North Coast up to Ballito, the Upper
    // Highway area, Pinetown and the South Coast down to
    // Amanzimtoti). Two deliberate exclusions, per the
    // shared-name discipline: Phoenix (the Durban township)
    // is already the Phoenix market's own name, and
    // Sydenham (the Durban suburb) is already in London's
    // city list, so both are left out here rather than made
    // ambiguous. No other city name here is shared with
    // another market's list, so every typed metro city
    // resolves uniquely. Build -338 (Jeff, 2026-12-12:
    // "All should do local currency"): Jeff ruled on
    // 2026-12-12 and this build wires it — Durban now
    // prices from the ZAR book: ZAR currency, R symbol,
    // R850 paid floor, ZAR_PLANS founding book (see
    // below). Durban starts
    // NOT live like every unlaunched market: it files and
    // counts, it does not launch itself.
    id: "durban",
    name: "Durban",
    label: "Durban, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Durban", "Umhlanga", "La Lucia", "Durban North", "Pinetown", "Westville", "Kloof", "Hillcrest", "Gillitts", "Waterfall", "Botha's Hill", "Amanzimtoti", "Ballito", "Salt Rock", "Umdloti", "Tongaat", "Verulam", "KwaMashu", "Umlazi", "Chatsworth", "Queensburgh", "New Germany", "Reservoir Hills", "Glenwood", "Morningside", "Berea", "Musgrave"],
  },
  {
    // Build -318 (Jeff, 2026-12-11): Pretoria joins the
    // roster in the same deploy as Cape Town (see the Cape
    // Town note above for the order). The entry carries the
    // genuine Pretoria metro-area city list: the city
    // itself plus the City of Tshwane suburbs and towns
    // people actually type, Centurion included (see the
    // Johannesburg note above: Centurion files here, not
    // there). Three deliberate exclusions, per the
    // shared-name discipline: Brooklyn, Lynnwood and
    // Arcadia (all real Pretoria suburbs) are already in
    // other markets' city lists (New York City/Wellington,
    // Seattle and Los Angeles respectively), so all three
    // are left out here rather than made ambiguous. No
    // other city name here is shared with another market's
    // list, so every typed metro city resolves uniquely.
    // Build -338 (Jeff, 2026-12-12: "All should do local
    // currency"): Jeff ruled on 2026-12-12 and this build
    // wires it — Pretoria now prices from the ZAR book:
    // ZAR currency, R symbol, R850 paid floor, ZAR_PLANS
    // founding book (see below). Pretoria starts NOT live like every
    // unlaunched market: it files and counts, it does not
    // launch itself.
    id: "pretoria",
    name: "Pretoria",
    label: "Pretoria, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Pretoria", "Centurion", "Irene", "Rooihuiskraal", "Wierda Park", "Menlo Park", "Waterkloof", "Hatfield", "Sunnyside", "Faerie Glen", "Garsfontein", "Moreleta Park", "Silver Lakes", "Montana", "Akasia", "Soshanguve", "Mamelodi", "Atteridgeville", "Laudium", "Hammanskraal", "Bronkhorstspruit", "Cullinan", "Rayton", "Erasmuskloof"],
  },
  {
    // Build -318 (Jeff, 2026-12-11): Stellenbosch joins
    // the roster in the same deploy as Cape Town (see the
    // Cape Town note above for the order). The entry
    // carries the genuine Stellenbosch metro-area city
    // list: the town itself plus the Stellenbosch
    // municipality towns and suburbs people actually type,
    // Franschhoek included (it sits inside the same
    // municipality). The designed relationship with Cape
    // Town is one-way and deliberate: Stellenbosch is NOT
    // in Cape Town's city list (see the Cape Town note), so
    // a bare typed "Stellenbosch" resolves uniquely to
    // this market and the exact market name keeps working
    // through the claim flow. Paarl and Wellington (the
    // neighbouring Drakenstein towns) are left out:
    // Wellington's name already files to the Miami and
    // Wellington markets, and Paarl stays unlisted demand
    // rather than a guessed filing. No other city name
    // here is shared with another market's list, so every
    // typed metro city resolves uniquely. Build -338
    // (Jeff, 2026-12-12: "All should do local currency"):
    // Jeff ruled on 2026-12-12 and this build wires it —
    // Stellenbosch now prices from the ZAR book: ZAR
    // currency, R symbol, R850 paid floor, ZAR_PLANS
    // founding book (see below). Stellenbosch starts NOT live like every
    // unlaunched market: it files and counts, it does not
    // launch itself. The roster is 70 markets.
    id: "stellenbosch",
    name: "Stellenbosch",
    label: "Stellenbosch, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Stellenbosch", "Kayamandi", "Kylemore", "Pniel", "Idas Valley", "Cloetesville", "Jamestown", "Die Boord", "Welgevonden", "Franschhoek", "Klapmuts", "Koelenhof", "Vlottenburg", "Lynedoch", "Raithby", "Technopark"],
  },
  {
    // Build -345 (Jeff, 2026-12-12): Honolulu joins the
    // roster as the 71st founding market on Jeff's explicit
    // order, in the Build -282 (Myrtle Beach) shape: a recent
    // US market with its genuine metro-area city list, the
    // standard US founding book and no currency fields.
    // Honolulu is Oahu only: the other Hawaiian islands are
    // not in this market; they earn their own markets on
    // genuine interest, per Jeff's standing rule. The entry
    // carries the genuine Oahu metro-area city list: the
    // city itself plus the Honolulu neighborhoods and the
    // commutable Oahu towns people actually type, from
    // Hawaii Kai in the east through Aiea, Pearl City and
    // Kapolei, up to Haleiwa and Kahuku on the North Shore,
    // across to Kaneohe and Kailua on the windward side and
    // down the Waianae coast, so a sign-up typing a metro
    // town files into Honolulu the same way a Clarksville
    // sign-up files into Nashville. The shared-name
    // discipline was run programmatically against every
    // other market's name and city list (case-insensitive)
    // and the final list has ZERO overlap: no Honolulu name
    // or city is shared with any other market. Two
    // deliberate exclusions, per that discipline: Sunset
    // Beach (the Oahu North Shore beach) is already in
    // Myrtle Beach's city list, and Salt Lake (the Honolulu
    // neighborhood) is an ambiguous name (Salt Lake City is
    // the Utah capital), so both are left out here rather
    // than made ambiguous. Money book is the standard US
    // founding book: no currency fields, so the USD default
    // applies (DEFAULT_CURRENCY) with the $50 paid floor
    // and the $199/$349/$699 plans. Like every unlaunched
    // market Honolulu starts NOT live (the live-flag
    // default lives in router.js): it files and counts, it
    // does not launch itself. The roster is 71 markets.
    id: "honolulu",
    name: "Honolulu",
    label: "Honolulu, Hawaii",
    country: "United States",
    cities: ["Honolulu", "Waikiki", "Manoa", "Makiki", "Kalihi", "Kaimuki", "Kahala", "Nuuanu", "Palolo", "Ala Moana", "Moiliili", "McCully", "Aina Haina", "Niu Valley", "Hawaii Kai", "Aiea", "Pearl City", "Waipahu", "Waipio", "Waikele", "Ewa Beach", "Kapolei", "Makakilo", "Mililani", "Mililani Mauka", "Wahiawa", "Whitmore Village", "Schofield Barracks", "Haleiwa", "Waialua", "Mokuleia", "Pupukea", "Kahuku", "Laie", "Hauula", "Punaluu", "Kaaawa", "Kahaluu", "Ahuimanu", "Temple Valley", "Kaneohe", "Kailua", "Waimanalo", "Waianae", "Makaha", "Nanakuli", "Maili"],
  },
  {
    // Build -346 (Jeff, 2026-12-12): São Paulo joins the
    // roster as a founding market on Jeff's explicit order.
    // The entry carries the genuine São Paulo metro-area
    // city list (Região Metropolitana de São Paulo): the
    // city itself plus the commutable municipalities people
    // actually type, so a sign-up typing Guarulhos or Mogi
    // das Cruzes files into São Paulo the same way a
    // Clarksville sign-up files into Nashville. The resolver
    // does NOT fold diacritics (see the Budapest entry's
    // note), so every accented name ALSO carries its
    // unaccented spelling (Sao Paulo, Santo Andre, Maua and
    // the rest) — both spellings file here and nowhere else.
    // ("Itapecerica da Serra" is spelled without accents in
    // Portuguese, so it appears once.) The shared-name
    // discipline was run programmatically against every
    // other market's name and city list (case-insensitive)
    // and the final list has ZERO overlap. Build -338
    // pattern (Jeff, 2026-12-12: "All should do local
    // currency"): São Paulo prices from the BRL book at the
    // stated fixed rate 1 USD = 5.75 BRL (spot 2026-12-12:
    // Finnhub 5.7448, xe 5.7528): BRL currency, R$ symbol,
    // R$290 paid floor, BRL_PLANS founding book (see below).
    // App-side recorded prices only — no Stripe objects.
    // Like every unlaunched market São Paulo starts NOT
    // live (the live-flag default lives in router.js): it
    // files and counts, it does not launch itself. Brazil
    // joins the country set.
    id: "sao-paulo",
    name: "São Paulo",
    label: "São Paulo, Brazil",
    country: "Brazil",
    currency: "BRL",
    currencySymbol: "R$",
    paidFloor: 290,
    cities: ["São Paulo", "Guarulhos", "Osasco", "Santo André", "São Bernardo do Campo", "São Caetano do Sul", "Mauá", "Diadema", "Mogi das Cruzes", "Barueri", "Carapicuíba", "Cotia", "Embu das Artes", "Taboão da Serra", "Itaquaquecetuba", "Suzano", "Poá", "Ferraz de Vasconcelos", "Francisco Morato", "Franco da Rocha", "Caieiras", "Mairiporã", "Arujá", "Santa Isabel", "Itapevi", "Jandira", "Santana de Parnaíba", "Cajamar", "Pirapora do Bom Jesus", "Vargem Grande Paulista", "Ribeirão Pires", "Rio Grande da Serra", "Itapecerica da Serra", "Embu-Guaçu", "Guararema", "Biritiba Mirim", "Salesópolis", "Sao Paulo", "Santo Andre", "Sao Bernardo do Campo", "Sao Caetano do Sul", "Maua", "Carapicuiba", "Taboao da Serra", "Poa", "Mairipora", "Aruja", "Santana de Parnaiba", "Ribeirao Pires", "Embu-Guacu", "Salesopolis"],
  },
  {
    // Build -346 (Jeff, 2026-12-12): Bogotá joins the
    // roster as a founding market on Jeff's explicit order,
    // in the same deploy as São Paulo (see the São Paulo
    // note above for the order). The entry carries the
    // genuine Bogotá metro-area city list: the city itself
    // plus the commutable Cundinamarca municipalities
    // people actually type (Soacha, Chía, Cajicá, Zipaquirá
    // and the Sabana towns), so a sign-up typing Chía files
    // into Bogotá the same way a Clarksville sign-up files
    // into Nashville. The resolver does NOT fold
    // diacritics, so every accented name ALSO carries its
    // unaccented spelling (Bogota, Chia, Cajica and the
    // rest). Madrid (the Cundinamarca town) was checked
    // programmatically against every other market's name
    // and city list: it appears nowhere else, so it stays.
    // The final list has ZERO overlap with any other
    // market. Build -338 pattern: Bogotá prices from the
    // COP book at the stated fixed rate 1 USD = 3,488 COP
    // (Finnhub spot 2026-12-12: 3,487.64): COP currency,
    // $ symbol (the CAD precedent: the local peso sign),
    // $174,000 paid floor, COP_PLANS founding book (see
    // below). App-side recorded prices only — no Stripe
    // objects. Bogotá starts NOT live like every unlaunched
    // market. Colombia joins the country set.
    id: "bogota",
    name: "Bogotá",
    label: "Bogotá, Colombia",
    country: "Colombia",
    currency: "COP",
    currencySymbol: "$",
    paidFloor: 174000,
    cities: ["Bogotá", "Soacha", "Chía", "Cajicá", "Cota", "Funza", "Mosquera", "Madrid", "Facatativá", "Zipaquirá", "Sopó", "La Calera", "Tabio", "Tenjo", "Tocancipá", "Gachancipá", "El Rosal", "Subachoque", "Bojacá", "Cogua", "Nemocón", "Sesquilé", "Guasca", "Guatavita", "Choachí", "Chipaque", "Sibaté", "Bogota", "Chia", "Cajica", "Facatativa", "Zipaquira", "Sopo", "Tocancipa", "Gachancipa", "Bojaca", "Nemocon", "Sesquile", "Choachi", "Sibate"],
  },
  {
    // Build -376 (Jeff, 2026-12-13): Medellín joins the
    // roster as a founding market on Jeff's explicit order,
    // placed right after Bogotá (the Build -346 pattern).
    // The entry carries the genuine Valle de Aburrá metro
    // city list: the city itself plus the municipalities
    // of the valley people actually type (Bello, Envigado,
    // Itagüí, Sabaneta, La Estrella, Caldas, Copacabana,
    // Girardota, Barbosa), so a sign-up typing Envigado
    // files into Medellín the same way a Clarksville
    // sign-up files into Nashville. The resolver does NOT
    // fold diacritics, so the accented names ALSO carry
    // their unaccented spellings (Medellin, Itagui). Every
    // name on the list was checked programmatically
    // against every other market's name and city list
    // before finalizing: ZERO overlap, nothing excluded
    // and nothing renamed. Money is the EXISTING COP book
    // (Build -346): COP currency, $ symbol, $174,000 paid
    // floor, COP_PLANS founding book — no new book, the
    // book is keyed by currency. App-side recorded prices
    // only — no Stripe objects. Medellín starts NOT live
    // like every unlaunched market. Colombia is already in
    // the country set.
    id: "medellin",
    name: "Medellín",
    label: "Medellín, Colombia",
    country: "Colombia",
    currency: "COP",
    currencySymbol: "$",
    paidFloor: 174000,
    cities: ["Medellín", "Bello", "Envigado", "Itagüí", "Sabaneta", "La Estrella", "Caldas", "Copacabana", "Girardota", "Barbosa", "Medellin", "Itagui"],
  },
  {
    // Build -346 (Jeff's standing new-city rule, applied
    // 2026-12-12): Gqeberha joins the roster as its own
    // founding market. A verified Gqeberha creator
    // (@samomblogs) was held out of outreach because the
    // market string "Gqeberha" resolved to nothing: Build
    // -318's five South Africa markets are Cape Town,
    // Johannesburg, Durban, Pretoria and Stellenbosch, and
    // Gqeberha appeared nowhere in this roster. Gqeberha is
    // the Nelson Mandela Bay metro city formerly named Port
    // Elizabeth (renamed 2021); it is NOT Stellenbosch
    // (some 700 km away), so it is registered properly here
    // rather than aliased to any other market — "Port
    // Elizabeth" folds to "Gqeberha" in MARKET_NAME_ALIASES
    // exactly the way "Hampton Roads" folds to "Virginia
    // Beach". The entry carries the genuine Nelson Mandela
    // Bay metro city list: both names of the anchor city
    // (Gqeberha and Port Elizabeth), both spellings of the
    // renamed town Kariega/Uitenhage, Despatch and the
    // townships and suburbs people actually type. One
    // deliberate exclusion, per the shared-name discipline:
    // New Brighton (a real Gqeberha township) is already in
    // Christchurch's city list, so it is left out here
    // rather than made ambiguous; Walmer and Lorraine were
    // checked programmatically and appear in no other
    // market's list, so they stay. The final list has ZERO
    // overlap with any other market. Money is the EXISTING
    // ZAR book (Build -338): ZAR currency, R symbol, R850
    // paid floor, ZAR_PLANS founding book (R3,449/R6,099/
    // R12,199, R1,700 founding credit) — no new book.
    // Gqeberha starts NOT live like every unlaunched
    // market. South Africa is already in the country set.
    id: "gqeberha",
    name: "Gqeberha",
    label: "Gqeberha, South Africa",
    country: "South Africa",
    currency: "ZAR",
    currencySymbol: "R",
    paidFloor: 850,
    cities: ["Gqeberha", "Port Elizabeth", "Kariega", "Uitenhage", "Despatch", "Motherwell", "KwaZakhele", "Zwide", "Ibhayi", "Bluewater Bay", "Summerstrand", "Walmer", "Lorraine", "Seaview", "Greenbushes", "Cotswold", "Framesby", "Kabega Park", "Rowallan Park", "Kwanobuhle"],
  },
  // Build -251 (Jeff, 2026-11-22: "Add them as city pages and
  // markets in the app. Not a real blocker if we do that"):
  // Sydney, Melbourne and Vancouver join the canonical roster
  // as founding markets (not live for money; activation stays
  // Jeff's tap). Sydney and Melbourne price in AUD: converted
  // from the USD canon at USD/AUD 1.52 the London way (tiers
  // end in 9 just under the straight conversion; floor and
  // credit on clean points): $50 floor -> A$75 (76 at rate);
  // $100 credit -> A$150; tiers $199/$349/$699 -> A$299 /
  // A$529 / A$1,059 (302.5 / 530.5 / 1,062.5 at rate). First
  // months: A$149 / A$379 / A$909. The founding book is
  // AUD_PLANS. Vancouver prices in CAD like Toronto and
  // Montreal (CA$70 floor, CAD_PLANS founding book).
  {
    id: "sydney",
    name: "Sydney",
    label: "Sydney, Australia",
    country: "Australia",
    currency: "AUD",
    currencySymbol: "$",
    paidFloor: 75,
    cities: ["Sydney", "Parramatta", "North Sydney", "Chatswood", "Manly", "Bondi", "Newtown", "Surry Hills", "Randwick", "Hornsby", "Blacktown", "Penrith", "Liverpool", "Campbelltown", "Sutherland", "Cronulla", "Ryde", "Epping", "Bankstown", "Hurstville", "Auburn", "Strathfield", "Burwood", "Ashfield", "Marrickville", "Mosman", "Lane Cove", "Castle Hill"],
  },
  {
    id: "melbourne",
    name: "Melbourne",
    label: "Melbourne, Australia",
    country: "Australia",
    currency: "AUD",
    currencySymbol: "$",
    paidFloor: 75,
    cities: ["Melbourne", "Fitzroy", "Richmond", "Brunswick", "Northcote", "Coburg", "Preston", "Footscray", "Sunshine", "Essendon", "Moonee Ponds", "Prahran", "South Yarra", "St Kilda", "Brighton", "Box Hill", "Ringwood", "Dandenong", "Frankston", "Springvale", "Clayton", "Oakleigh", "Glen Waverley", "Doncaster", "Heidelberg", "Epping", "Werribee", "Hoppers Crossing", "Broadmeadows", "Cranbourne", "Pakenham", "Mordialloc"],
  },
  // Build -502 (Jeff, 2026-12-29): Perth joins the
  // roster under the create-the-city rule — a ready
  // creator (@uv_down_under) is based in Perth and
  // waiting, so the market is created (listed,
  // inviting, NOT live) and his record is set to it
  // after this deploy. Perth is a NEW Australian
  // market in the exact Sydney/Melbourne shape
  // (AUD/$/A$75 floor, the existing AUD_PLANS book
  // via PLAN_BOOK), carrying its genuine Western
  // Australia metro. Like every unlaunched market
  // Perth starts NOT live.
  {
    id: "perth",
    name: "Perth",
    label: "Perth, Australia",
    country: "Australia",
    currency: "AUD",
    currencySymbol: "$",
    paidFloor: 75,
    cities: ["Perth", "Fremantle", "Joondalup", "Mandurah", "Midland", "Wanneroo", "Canning Vale", "Victoria Park", "Subiaco", "Scarborough", "Gosnells", "Cannington", "Ellenbrook", "Butler", "Baldivis", "Kwinana", "Stirling", "Osborne Park", "Cottesloe"],
  },
  {
    id: "vancouver",
    name: "Vancouver",
    label: "Vancouver, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Vancouver", "Burnaby", "Richmond", "Surrey", "Langley", "Delta", "Tsawwassen", "Ladner", "Coquitlam", "Port Coquitlam", "Port Moody", "New Westminster", "North Vancouver", "West Vancouver", "Maple Ridge", "Pitt Meadows", "White Rock", "Anmore", "Belcarra"],
  },
  {
    id: "calgary",
    name: "Calgary",
    label: "Calgary, Canada",
    country: "Canada",
    // Canada prices in CAD, same override as Toronto,
    // Montreal and Vancouver (CA$70 floor, CAD_PLANS book).
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Calgary", "Airdrie", "Cochrane", "Okotoks", "Chestermere", "Strathmore", "High River", "Crossfield", "Langdon", "Irricana", "Bragg Creek"],
  },
  {
    id: "toronto",
    name: "Toronto",
    label: "Toronto, Canada",
    country: "Canada",
    // Build -118: Canada prices in CAD. Converted from the USD
    // canon at USD/CAD 1.40 (spot 1.397, 2026-11-03): the $50
    // floor is CA$70 exactly; the founding book is CAD_PLANS.
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Toronto", "Mississauga", "Brampton", "Markham", "Vaughan", "Richmond Hill", "Oakville", "Burlington", "Milton", "Ajax", "Pickering", "Whitby", "Oshawa", "Newmarket", "Aurora", "Caledon", "Georgetown"],
  },
  {
    id: "montreal",
    name: "Montreal",
    label: "Montreal, Canada",
    country: "Canada",
    // Build -118: CAD, same override as Toronto (CA$70 floor,
    // CAD_PLANS founding book).
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Montreal", "Laval", "Longueuil", "Terrebonne", "Brossard", "Repentigny", "Saint-Jean-sur-Richelieu", "Boucherville", "Dollard-des-Ormeaux", "Blainville", "Châteauguay", "Saint-Eustache", "Mascouche", "Vaudreuil-Dorion", "Kirkland", "Pointe-Claire", "Sainte-Thérèse", "Mirabel", "La Prairie", "Candiac"],
  },
  {
    // Build -465 (Jeff, 2026-12-20: "You can add other
    // markets whatever you see fit, just make sure they get
    // the treatment to be available and have city pages etc
    // like all the rest"): four Canadian markets join the
    // roster on genuine harvested benches, in the Build -460
    // listing pattern. Ottawa carries an 8-record bench
    // (ottawa-emailable-bench-2026-12-18 plus converted and
    // nondir benches), Halifax 3 records, Saskatoon 2 and
    // Victoria 2 — every record a measured creator with a
    // verified published email, previously reachable only
    // city-free because these markets were not listed. Each
    // is ONE market with its genuine metro list, Canada /
    // CAD / $ / CA$70 paid floor, pricing from the CAD_PLANS
    // founding book like Toronto, Calgary, Montreal and
    // Vancouver. Shared-name discipline run programmatically
    // against every other market's name and city list:
    // Chelsea and Wakefield (Ottawa) sit in other markets'
    // lists, Fairview, Enfield and Chester (Halifax) and
    // Aberdeen (Saskatoon) likewise, so all six are left out
    // rather than made ambiguous. ONE deliberate shared
    // name: "Halifax" also sits in Leeds' city list (the
    // West Yorkshire town); the country hint in
    // resolveTypedCity breaks the tie, the same designed
    // pattern as Athlone, Wexford and Dundalk in the Dublin
    // entry. All four start NOT live like every unlaunched
    // market: they file and count, they do not launch
    // themselves.
    id: "ottawa",
    name: "Ottawa",
    label: "Ottawa, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Ottawa", "Gatineau", "Kanata", "Nepean", "Orléans", "Barrhaven", "Stittsville", "Manotick", "Rockcliffe Park", "Vanier", "Gloucester", "Hull", "Aylmer", "Kemptville", "Carleton Place", "Arnprior", "Rockland", "Embrun", "Russell"],
  },
  {
    id: "halifax",
    name: "Halifax",
    label: "Halifax, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Halifax", "Dartmouth", "Bedford", "Sackville", "Cole Harbour", "Spryfield", "Hammonds Plains", "Timberlea", "Fall River", "Waverley", "Eastern Passage", "Cow Bay", "Herring Cove", "Clayton Park", "Rockingham", "Mount Uniacke", "Elmsdale", "Lantz", "Musquodoboit Harbour", "Tantallon", "Hubbards"],
  },
  {
    id: "saskatoon",
    name: "Saskatoon",
    label: "Saskatoon, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Saskatoon", "Warman", "Martensville", "Osler", "Dalmeny", "Langham", "Clavet", "Dundurn", "Delisle", "Rosthern", "Hague", "Vanscoy", "Asquith", "Borden", "Radisson", "Allan", "Bradwell", "Colonsay", "Viscount"],
  },
  {
    id: "victoria",
    name: "Victoria",
    label: "Victoria, Canada",
    country: "Canada",
    currency: "CAD",
    currencySymbol: "$",
    paidFloor: 70,
    cities: ["Victoria", "Saanich", "Oak Bay", "Esquimalt", "Langford", "Colwood", "View Royal", "Highlands", "Metchosin", "Sooke", "Sidney", "North Saanich", "Central Saanich", "Brentwood Bay", "Saanichton", "Cordova Bay", "Gordon Head", "Cadboro Bay"],
  },
  {
    // Build -117 (2026-11-03): Auckland restored (it was on the
    // roster 2026-10-18 to 2026-10-23) as a full metro market:
    // the supercity suburbs plus the commutable fringe (the
    // Hibiscus Coast, Warkworth's southern neighbours, Pukekohe
    // and Waiuku). Area spellings are the plain typed forms so
    // the typed-city resolver matches what people type.
    id: "auckland",
    name: "Auckland",
    label: "Auckland, New Zealand",
    country: "New Zealand",
    // Build -118: NZ prices in NZD. Converted from the USD
    // canon at USD/NZD 1.78 (NZD/USD spot 0.5626, 2026-11-03):
    // NZ$90 paid floor; the founding book is NZD_PLANS.
    currency: "NZD",
    currencySymbol: "$",
    paidFloor: 90,
    cities: ["Auckland", "Auckland CBD", "Ponsonby", "Grey Lynn", "Westmere", "Herne Bay", "Parnell", "Remuera", "Kohimarama", "Mission Bay", "St Heliers", "Glendowie", "Meadowbank", "Orakei", "Stonefields", "Ellerslie", "Greenlane", "Penrose", "Onehunga", "Mount Eden", "Kingsland", "Sandringham", "Mount Albert", "Point Chevalier", "Waterview", "Mount Roskill", "Three Kings", "Lynfield", "Blockhouse Bay", "New Lynn", "Glen Eden", "Titirangi", "Laingholm", "Swanson", "Ranui", "Massey", "Westgate", "West Harbour", "Hobsonville", "Whenuapai", "Greenhithe", "Albany", "Takapuna", "Devonport", "Birkenhead", "Northcote", "Glenfield", "Browns Bay", "Torbay", "Long Bay", "Silverdale", "Milldale", "Orewa", "Whangaparaoa", "Red Beach", "Gulf Harbour", "Riverhead", "Kumeu", "Huapai", "Helensville", "Waimauku", "Muriwai", "Piha", "Howick", "Botany", "Flat Bush", "Dannemora", "East Tamaki", "Pakuranga", "Half Moon Bay", "Bucklands Beach", "Beachlands", "Maraetai", "Whitford", "Clevedon", "Manukau", "Otara", "Papatoetoe", "Mangere", "Mangere Bridge", "Otahuhu", "Papakura", "Takanini", "Drury", "Karaka", "Pukekohe", "Waiuku", "Tuakau"],
  },
  {
    // Build -117 (2026-11-03): Wellington is ONE market — the
    // city, Porirua, the Hutt Valley and the Kapiti Coast.
    id: "wellington",
    name: "Wellington",
    label: "Wellington, New Zealand",
    country: "New Zealand",
    // Build -118: NZD, same override as Auckland (NZ$90 floor,
    // NZD_PLANS founding book).
    currency: "NZD",
    currencySymbol: "$",
    paidFloor: 90,
    cities: ["Wellington", "Te Aro", "Thorndon", "Mount Victoria", "Oriental Bay", "Kelburn", "Aro Valley", "Mount Cook", "Newtown", "Berhampore", "Brooklyn", "Island Bay", "Lyall Bay", "Kilbirnie", "Hataitai", "Seatoun", "Wadestown", "Northland", "Karori", "Crofton Downs", "Ngaio", "Khandallah", "Johnsonville", "Tawa", "Grenada North", "Porirua", "Elsdon", "Aotea", "Titahi Bay", "Mana", "Plimmerton", "Pukerua Bay", "Paekakariki", "Raumati", "Paraparaumu", "Paraparaumu Beach", "Waikanae", "Otaki", "Petone", "Maungaraki", "Lower Hutt", "Moera", "Alicetown", "Eastbourne", "Days Bay", "Wainuiomata", "Stokes Valley", "Upper Hutt", "Heretaunga", "Silverstream", "Pinehaven", "Totara Park"],
  },
  {
    // Build -117 (2026-11-03): Christchurch is ONE market —
    // the city plus the Waimakariri and Selwyn commuter towns
    // and Banks Peninsula.
    id: "christchurch",
    name: "Christchurch",
    label: "Christchurch, New Zealand",
    country: "New Zealand",
    // Build -118: NZD, same override as Auckland (NZ$90 floor,
    // NZD_PLANS founding book).
    currency: "NZD",
    currencySymbol: "$",
    paidFloor: 90,
    cities: ["Christchurch", "Christchurch Central", "Riccarton", "Upper Riccarton", "Ilam", "Burnside", "Fendalton", "Merivale", "Mairehau", "Shirley", "Edgeware", "Papanui", "Bishopdale", "Belfast", "Redwood", "Harewood", "Avonhead", "Russley", "Yaldhurst", "Sockburn", "Hornby", "Wigram", "Halswell", "Hoon Hay", "Spreydon", "Addington", "St Martins", "Opawa", "Woolston", "Ferrymead", "Heathcote Valley", "Cashmere", "Mount Pleasant", "Redcliffs", "Sumner", "Lyttelton", "Governors Bay", "Diamond Harbour", "New Brighton", "South New Brighton", "Aranui", "Waimairi Beach", "Parklands", "Burwood", "Spencerville", "Templeton", "Prebbleton", "Lincoln", "Rolleston", "West Melton", "Darfield", "Kirwee", "Tai Tapu", "Leeston", "Burnham", "Rangiora", "Kaiapoi", "Woodend", "Pegasus", "Tuahiwi", "Ohoka", "Fernside", "Oxford", "Amberley", "Little River", "Akaroa"],
  },
  {
    // Build -468 (Jeff, 2026-12-21): the Christmas-map
    // listing build. Jeff ordered the missing markets in
    // the countries the Dec 24/25 send map names (Hindu,
    // Jewish, Buddhist and Muslim-majority countries, plus
    // the Middle East and Southeast Asia he added), on his
    // payment condition: Stripe or a currency solution must
    // work in each market. Twenty-six markets join the
    // roster in this build — Southeast Asia first here,
    // then the Middle East, then South Asia — each ONE
    // market with its genuine metro list, MARKET_COORDS
    // point, COUNTRY_ALIASES entries and a local-currency
    // founding book wherever Stripe supports the currency
    // for a US account (docs.stripe.com/currencies,
    // verified 2026-12-21). The new books are crew
    // conversions of the USD canon ($199/$349/$599, $100
    // founding credit, $50 paid floor) at spot, rounded to
    // clean local points the Build -118 way — NOT Jeff-set
    // local price points like India's book. Money stays
    // Recorded-class only: no Stripe prices exist for these
    // books and none may be created from them. All 26 start
    // NOT live like every unlaunched market — founding
    // sign-ups only; marketsLive stays 0. The roster is
    // 136 markets across 45 countries.
    id: "bangkok",
    name: "Bangkok",
    label: "Bangkok, Thailand",
    country: "Thailand",
    currency: "THB",
    currencySymbol: "฿",
    paidFloor: 1550,
    cities: ["Bangkok", "Nonthaburi", "Pak Kret", "Samut Prakan", "Pathum Thani", "Rangsit", "Nakhon Pathom", "Samut Sakhon", "Bang Bua Thong", "Bang Yai", "Bang Na", "Lat Krabang", "Prawet", "Thonburi", "Bang Khae", "Nong Khaem", "Min Buri", "Bueng Kum", "Khan Na Yao", "Lam Luk Ka", "Saphan Sung"],
  },
  {
    id: "kuala-lumpur",
    name: "Kuala Lumpur",
    label: "Kuala Lumpur, Malaysia",
    country: "Malaysia",
    currency: "MYR",
    currencySymbol: "RM",
    paidFloor: 200,
    cities: ["Kuala Lumpur", "Petaling Jaya", "Shah Alam", "Subang Jaya", "Klang", "Ampang", "Cheras", "Kajang", "Selayang", "Rawang", "Puchong", "Putrajaya", "Cyberjaya", "Sepang", "Banting", "Semenyih", "Bangi", "Damansara", "Kelana Jaya", "Setapak", "Gombak", "Batu Caves", "Kepong", "Sungai Buloh", "Seri Kembangan", "Balakong", "USJ"],
  },
  {
    id: "jakarta",
    name: "Jakarta",
    label: "Jakarta, Indonesia",
    country: "Indonesia",
    currency: "IDR",
    currencySymbol: "Rp",
    paidFloor: 800000,
    cities: ["Jakarta", "Bogor", "Depok", "Tangerang", "Tangerang Selatan", "South Tangerang", "Bekasi", "Cikarang", "Cibinong", "Serpong", "Ciputat", "Pamulang", "Tambun", "Karawaci", "Cibubur", "Cimanggis", "Bojong Gede", "Parung", "Legok", "Curug", "Ciledug", "Pondok Gede", "Jatiasih"],
  },
  {
    id: "bali",
    name: "Bali",
    label: "Bali, Indonesia",
    country: "Indonesia",
    currency: "IDR",
    currencySymbol: "Rp",
    paidFloor: 800000,
    cities: ["Bali", "Denpasar", "Ubud", "Kuta", "Legian", "Seminyak", "Kerobokan", "Canggu", "Pererenan", "Berawa", "Sanur", "Jimbaran", "Tuban", "Kedonganan", "Nusa Dua", "Benoa", "Ungasan", "Pecatu", "Uluwatu", "Gianyar", "Sukawati", "Batubulan", "Tabanan", "Mengwi", "Dalung", "Renon", "Mas", "Peliatan", "Pengosekan", "Nyuh Kuning", "Sayan", "Tegallalang"],
  },
  {
    id: "ho-chi-minh-city",
    name: "Ho Chi Minh City",
    label: "Ho Chi Minh City, Vietnam",
    country: "Vietnam",
    currency: "VND",
    currencySymbol: "₫",
    paidFloor: 1250000,
    cities: ["Ho Chi Minh City", "Saigon", "Thu Duc", "Thu Dau Mot", "Di An", "Thuan An", "Bien Hoa", "Long An", "Tan An", "Ben Luc", "Duc Hoa", "Can Giuoc", "Nhon Trach", "Long Thanh", "Trang Bom", "Hoc Mon", "Cu Chi", "Binh Chanh", "Nha Be", "Go Vap", "Tan Binh", "Phu Nhuan", "Binh Thanh", "Tan Phu", "Binh Tan"],
  },
  {
    id: "hanoi",
    name: "Hanoi",
    label: "Hanoi, Vietnam",
    country: "Vietnam",
    currency: "VND",
    currencySymbol: "₫",
    paidFloor: 1250000,
    cities: ["Hanoi", "Ha Dong", "Son Tay", "Bac Ninh", "Tu Son", "Hung Yen", "Vinh Yen", "Phuc Yen", "Hai Duong", "Phu Ly", "Dong Anh", "Gia Lam", "Long Bien", "Thanh Tri", "Hoai Duc", "Dan Phuong", "Quoc Oai", "Thach That", "Chuong My", "Thanh Oai", "Thuong Tin", "Phu Xuyen", "Ung Hoa", "Me Linh", "Soc Son", "Tu Liem", "Cau Giay", "Thanh Xuan", "Hoang Mai", "Hai Ba Trung", "Dong Da", "Ba Dinh", "Tay Ho", "Hoan Kiem"],
  },
  {
    id: "phnom-penh",
    name: "Phnom Penh",
    label: "Phnom Penh, Cambodia",
    country: "Cambodia",
    currency: "KHR",
    currencySymbol: "៛",
    paidFloor: 200000,
    cities: ["Phnom Penh", "Ta Khmau", "Koh Pich", "Chroy Changvar", "Sen Sok", "Porsenchey", "Prek Pnov", "Dangkao", "Kamboul", "Russey Keo", "Tuol Kouk", "Chamkar Mon", "Boeung Keng Kang", "Daun Penh", "Mean Chey", "Chbar Ampov", "Kien Svay", "Areyksat", "Koh Dach", "Prek Leap", "Bak Khaeng", "Stung Meanchey", "Tuol Tom Poung", "Russian Market", "Tonle Bassac", "Phnom Penh Thmei", "Boeung Kak", "Wat Phnom", "Nirouth", "Veal Sbov", "Prek Eng", "Lvea Aem", "Sarika Keo", "Chraing Chamres"],
  },
  {
    id: "yangon",
    name: "Yangon",
    label: "Yangon, Myanmar",
    country: "Myanmar",
    currency: "MMK",
    currencySymbol: "K",
    paidFloor: 100000,
    cities: ["Yangon", "Dala", "Thanlyin", "Insein", "Mingaladon", "Mayangone", "Kamayut", "Bahan", "Sanchaung", "Ahlone", "Kyimyindaing", "Lanmadaw", "Latha", "Pabedan", "Kyauktada", "Botahtaung", "Pazundaung", "Mingala Taungnyunt", "Tamwe", "Thingangyun", "South Okkalapa", "North Okkalapa", "Thaketa", "Dawbon", "Dagon", "South Dagon", "North Dagon", "East Dagon", "Dagon Seikkan", "Hlaing", "Hlaingthaya", "Shwepyitha", "Yankin", "Seikkan", "Kambe"],
  },
  {
    id: "vientiane",
    name: "Vientiane",
    label: "Vientiane, Laos",
    country: "Laos",
    currency: "LAK",
    currencySymbol: "₭",
    paidFloor: 1000000,
    cities: ["Vientiane", "Chanthabuly", "Sikhottabong", "Xaysettha", "Sisattanak", "Naxaithong", "Xaythany", "Hadxayfong", "Sangthong", "Pak Ngeum", "Thadeua", "Dongdok", "Sikhai", "That Luang", "Phonphanao", "Saphanthong", "Thongkang", "Nongbone", "Dongnasok", "Nongtha", "Phonthan", "Khamsavath", "Dongpalan", "Phonsavanh", "Tha Ngon", "Sithan Neua"],
  },
  {
    id: "bandar-seri-begawan",
    name: "Bandar Seri Begawan",
    label: "Bandar Seri Begawan, Brunei",
    country: "Brunei",
    currency: "BND",
    currencySymbol: "B$",
    paidFloor: 65,
    cities: ["Bandar Seri Begawan", "Gadong", "Kiulap", "Kiarong", "Tungku", "Rimba", "Lambak", "Lambak Kanan", "Manggis", "Madang", "Berakas", "Sungai Akar", "Mentiri", "Pulaie", "Salambigar", "Bunut", "Jerudong", "Sengkurong", "Kilanas", "Bengkurong", "Sinarubai", "Mulaut", "Katok", "Mata-Mata", "Anggerek Desa", "Kumbang Pasang", "Burong Pingai Berakas", "Pangkalan Batu", "Limau Manis", "Masin", "Tanjong Nangka"],
  },
  {
    // Build -468 (Jeff, 2026-12-21): the Middle East group
    // of the Christmas-map listing build (see the Bangkok
    // note for the full build record). Kuwait City is the
    // one exception to local currency: Stripe restricts
    // KWD presentment to UAE-based accounts, so a US Stripe
    // account cannot charge in dinars — Kuwait City carries
    // NO currency/currencySymbol/paidFloor fields and rides
    // the standard USD founding book and $50 floor, the
    // Manila shape, until a dinar rail exists.
    id: "tel-aviv",
    name: "Tel Aviv",
    label: "Tel Aviv, Israel",
    country: "Israel",
    currency: "ILS",
    currencySymbol: "₪",
    paidFloor: 150,
    cities: ["Tel Aviv", "Tel Aviv-Yafo", "Jaffa", "Ramat Gan", "Givatayim", "Bnei Brak", "Holon", "Bat Yam", "Rishon LeZion", "Petah Tikva", "Herzliya", "Ra'anana", "Kfar Saba", "Ramat Hasharon", "Hod Hasharon", "Netanya", "Rehovot", "Ness Ziona", "Yavne", "Ashdod", "Ashkelon", "Lod", "Ramla", "Modiin", "Rosh HaAyin", "Yehud", "Kiryat Ono", "Or Yehuda", "Azor", "Givat Shmuel", "Savion", "Kfar Shmaryahu", "Even Yehuda", "Kadima-Tzoran", "Kfar Yona", "Ganei Tikva", "Shoham", "Elad", "Be'er Ya'akov", "Gan Yavne", "Gedera", "Mazkeret Batya", "Kiryat Ekron"],
  },
  {
    id: "cairo",
    name: "Cairo",
    label: "Cairo, Egypt",
    country: "Egypt",
    currency: "EGP",
    currencySymbol: "E£",
    paidFloor: 2400,
    cities: ["Cairo", "Giza", "Shubra El Kheima", "Helwan", "Maadi", "Heliopolis", "Nasr City", "New Cairo", "Mokattam", "Zamalek", "Dokki", "Mohandessin", "Agouza", "Imbaba", "Ain Shams", "Zeitoun", "6th of October City", "Sheikh Zayed City", "Obour City", "El Shorouk", "Badr City", "New Administrative Capital", "Qalyub", "El Khanka", "Madinaty", "Rehab City", "Fifth Settlement", "Katameya", "El Tagamoa"],
  },
  {
    id: "istanbul",
    name: "Istanbul",
    label: "Istanbul, Turkey",
    country: "Turkey",
    currency: "TRY",
    currencySymbol: "₺",
    paidFloor: 2100,
    cities: ["Istanbul", "İstanbul", "Beyoğlu", "Beyoglu", "Beşiktaş", "Besiktas", "Şişli", "Sisli", "Kadıköy", "Kadikoy", "Üsküdar", "Uskudar", "Fatih", "Bakırköy", "Bakirkoy", "Ataşehir", "Atasehir", "Maltepe", "Kartal", "Pendik", "Tuzla", "Gebze", "Çayırova", "Cayirova", "Darıca", "Darica", "Beylikdüzü", "Beylikduzu", "Esenyurt", "Avcılar", "Avcilar", "Küçükçekmece", "Kucukcekmece", "Büyükçekmece", "Buyukcekmece", "Başakşehir", "Basaksehir", "Arnavutköy", "Arnavutkoy", "Beykoz", "Çekmeköy", "Cekmekoy", "Sancaktepe", "Sultanbeyli", "Ümraniye", "Umraniye", "Sarıyer", "Sariyer", "Eyüpsultan", "Kağıthane", "Kagithane", "Zeytinburnu", "Bayrampaşa", "Bayrampasa", "Esenler", "Güngören", "Gungoren", "Bağcılar", "Bagcilar", "Bahçelievler", "Bahcelievler", "Sultangazi", "Gaziosmanpaşa", "Gaziosmanpasa", "Adalar"],
  },
  {
    id: "doha",
    name: "Doha",
    label: "Doha, Qatar",
    country: "Qatar",
    currency: "QAR",
    currencySymbol: "QAR",
    paidFloor: 180,
    cities: ["Doha", "Al Rayyan", "Al Wakrah", "Al Wukair", "Lusail", "West Bay", "The Pearl", "Al Sadd", "Al Waab", "Al Gharrafa", "Al Duhail", "Al Markhiya", "Ain Khaled", "Abu Hamour", "Al Thumama", "Umm Salal", "Al Daayen"],
  },
  {
    id: "riyadh",
    name: "Riyadh",
    label: "Riyadh, Saudi Arabia",
    country: "Saudi Arabia",
    currency: "SAR",
    currencySymbol: "SAR",
    paidFloor: 190,
    cities: ["Riyadh", "Diriyah", "Al Olaya", "Al Malaz", "Al Nakheel", "Al Aqiq", "Hittin", "Al Yasmin", "Al Narjis", "Al Malqa", "Qurtubah", "Al Wadi", "Al Sahafa", "Al Naseem", "Al Shifa", "Al Suwaidi", "Laban", "Irqah", "Al Uraija", "Al Dar Al Baida", "Al Janadriyah", "Al Ammariyah"],
  },
  {
    id: "jeddah",
    name: "Jeddah",
    label: "Jeddah, Saudi Arabia",
    country: "Saudi Arabia",
    currency: "SAR",
    currencySymbol: "SAR",
    paidFloor: 190,
    cities: ["Jeddah", "Obhur Al Janoubia", "Obhur Al Shamaliya", "Al Hamra", "Al Rawdah", "Al Salamah", "Al Khalidiyah", "Al Zahra", "Al Nahdah", "Al Safa", "Al Marwah", "Al Samer", "Al Wurud", "Al Bawadi", "Al Faisaliyah", "Al Aziziyah", "Al Jamiah", "Al Sharafiyah", "Al Baghdadiyah", "Al Balad", "Thuwal", "Dhahban", "Al Murjan", "Al Basateen", "Al Mohammadiyah", "Al Shatee", "Al Andalus", "Al Ruwais", "Al Hindawiyah", "Al Amariyah"],
  },
  {
    id: "amman",
    name: "Amman",
    label: "Amman, Jordan",
    country: "Jordan",
    currency: "JOD",
    currencySymbol: "JOD",
    paidFloor: 35,
    cities: ["Amman", "Abdali", "Jabal Amman", "Jabal Al Weibdeh", "Abdoun", "Deir Ghbar", "Sweifieh", "Khalda", "Dabouq", "Jubeiha", "Sweileh", "Wadi Al Seir", "Bayader", "Marj Al Hamam", "Naour", "Zarqa", "Russeifa", "Salt", "Fuheis", "Mahis", "Ain Al Basha", "Sahab", "Muqabalain", "Khilda", "Tlaa Al Ali", "Shmeisani", "Jabal Al Hussein", "Marka", "Quweismeh", "Khirbet Al Souk", "Al Yadudah"],
  },
  {
    id: "kuwait-city",
    name: "Kuwait City",
    label: "Kuwait City, Kuwait",
    country: "Kuwait",
    cities: ["Kuwait City", "Salmiya", "Hawalli", "Mahboula", "Fintas", "Mangaf", "Fahaheel", "Ahmadi", "Jabriya", "Surra", "Qortuba", "Yarmouk", "Shuwaikh", "Dasman", "Sharq", "Bneid Al Gar", "Salwa", "Rumaithiya", "Bayan", "Mishref", "Sabah Al Salem", "Jahra", "Sulaibikhat", "Abdullah Al Salem", "Kaifan", "Faiha", "Shamiya", "Adailiya", "Khaldiya", "Mansouriya", "Nuzha", "Qadsiya", "Dasma"],
  },
  {
    id: "beirut",
    name: "Beirut",
    label: "Beirut, Lebanon",
    country: "Lebanon",
    currency: "LBP",
    currencySymbol: "LBP",
    paidFloor: 4500000,
    cities: ["Beirut", "Achrafieh", "Gemmayzeh", "Mar Mikhael", "Hamra", "Verdun", "Raouche", "Ain El Mreisseh", "Badaro", "Furn El Chebbak", "Sin El Fil", "Dekwaneh", "Jdeideh", "Baouchrieh", "Antelias", "Jal El Dib", "Dbayeh", "Zalka", "Hazmieh", "Baabda", "Hadath", "Choueifat", "Beit Mery", "Broummana", "Baabdat", "Mansourieh", "Fanar", "Ain Saadeh", "Jounieh", "Kaslik", "Sarba", "Zouk Mosbeh", "Zouk Mikael", "Adonis", "Haret Sakher"],
  },
  {
    id: "muscat",
    name: "Muscat",
    label: "Muscat, Oman",
    country: "Oman",
    currency: "OMR",
    currencySymbol: "OMR",
    paidFloor: 20,
    cities: ["Muscat", "Muttrah", "Ruwi", "Al Khuwair", "Al Ghubrah", "Bausher", "Al Azaiba", "Al Hail", "Al Mouj", "Al Ansab", "Ghala", "Rusayl", "Seeb", "Al Maabela", "Al Khoud", "Madinat Sultan Qaboos", "Qurum", "Shati Al Qurum", "Darsait", "Wadi Kabir", "Al Amerat", "Muscat Hills", "Al Bustan", "Sidab", "Haramil", "Yiti", "Qantab", "Al Jissah"],
  },
  {
    id: "manama",
    name: "Manama",
    label: "Manama, Bahrain",
    country: "Bahrain",
    currency: "BHD",
    currencySymbol: "BHD",
    paidFloor: 20,
    cities: ["Manama", "Muharraq", "Riffa", "Hamad Town", "Isa Town", "Sitra", "Budaiya", "Juffair", "Adliya", "Zinj", "Seef", "Sanabis", "Daih", "Jidhafs", "A'ali", "Aali", "Salmabad", "Tubli", "Jid Ali", "Sanad", "Al Eker", "Maameer", "Saar", "Jannusan", "Barbar", "Diraz", "Bani Jamra", "Al Jasra", "Hamala", "Demistan", "Karzakan", "Malikiyah", "Sadah", "Zallaq", "Askar", "Jaww", "Amwaj Islands", "Diyar Al Muharraq", "Hidd", "Galali", "Arad", "Busaiteen", "Samaheej", "Al Dair"],
  },
  {
    // Build -468 (Jeff, 2026-12-21): the South Asia group
    // of the Christmas-map listing build (see the Bangkok
    // note for the full build record). India was already on
    // the roster (Builds -460/-465); these five are its
    // neighbours, each with its own local-currency book.
    // One deliberate shared name: "Clifton" (Karachi) is
    // also a Nottingham city — a bare typed "Clifton" ties
    // by design and the country hint breaks it, the
    // Columbus "London" pattern (proven in-process:
    // "Clifton, Pakistan" -> Karachi, "Clifton, United
    // Kingdom" -> Nottingham).
    id: "karachi",
    name: "Karachi",
    label: "Karachi, Pakistan",
    country: "Pakistan",
    currency: "PKR",
    currencySymbol: "Rs",
    paidFloor: 14000,
    cities: ["Karachi", "Clifton", "DHA Karachi", "PECHS", "Gulshan-e-Iqbal", "Gulistan-e-Johar", "North Nazimabad", "Nazimabad", "Federal B Area", "Korangi", "Landhi", "Malir", "Gadap", "Bin Qasim", "Saddar", "Garden", "Lyari", "Kemari", "Orangi", "SITE", "Baldia", "New Karachi", "Surjani", "Scheme 33", "Bahria Town Karachi", "Gulshan-e-Maymar", "North Karachi", "Liaquatabad", "Shah Faisal", "Model Colony", "Malir Cantonment", "Korangi Creek"],
  },
  {
    id: "lahore",
    name: "Lahore",
    label: "Lahore, Pakistan",
    country: "Pakistan",
    currency: "PKR",
    currencySymbol: "Rs",
    paidFloor: 14000,
    cities: ["Lahore", "DHA Lahore", "Gulberg", "Model Town", "Johar Town", "Valencia Town", "Bahria Town Lahore", "Lake City", "DHA Rahbar", "Wapda Town", "Faisal Town", "Iqbal Town", "Allama Iqbal Town", "Samanabad", "Shadbagh", "Lahore Cantonment", "Walton", "Kot Lakhpat", "Township", "Green Town", "Sabzazar", "Mustafa Town", "EME Society", "Thokar Niaz Beg", "Raiwind", "Bedian", "Barki", "Manawan", "Shahdara", "Ichhra", "Mozang", "Anarkali"],
  },
  {
    id: "dhaka",
    name: "Dhaka",
    label: "Dhaka, Bangladesh",
    country: "Bangladesh",
    currency: "BDT",
    currencySymbol: "৳",
    paidFloor: 6000,
    cities: ["Dhaka", "Gulshan", "Banani", "Baridhara", "Dhanmondi", "Uttara", "Mirpur", "Mohammadpur", "Badda", "Bashundhara", "Khilgaon", "Rampura", "Aftabnagar", "Banasree", "Motijheel", "Paltan", "Kakrail", "Moghbazar", "Eskaton", "Farmgate", "Tejgaon", "Karwan Bazar", "Agargaon", "Shyamoli", "Adabor", "Lalmatia", "Kalabagan", "Azimpur", "Lalbagh", "Old Dhaka", "Wari", "Jatrabari", "Demra", "Keraniganj", "Savar", "Gazipur", "Tongi", "Narayanganj", "Fatullah", "Siddhirganj", "Rupganj", "Sonargaon", "Purbachal", "Ashulia"],
  },
  {
    id: "colombo",
    name: "Colombo",
    label: "Colombo, Sri Lanka",
    country: "Sri Lanka",
    currency: "LKR",
    currencySymbol: "Rs",
    paidFloor: 15000,
    cities: ["Colombo", "Dehiwala", "Mount Lavinia", "Ratmalana", "Moratuwa", "Sri Jayawardenepura Kotte", "Kotte", "Battaramulla", "Maharagama", "Kottawa", "Pannipitiya", "Boralesgamuwa", "Piliyandala", "Kesbewa", "Homagama", "Kaduwela", "Malabe", "Athurugiriya", "Talawatugoda", "Rajagiriya", "Nawala", "Nugegoda", "Kohuwala", "Wellawatte", "Bambalapitiya", "Kollupitiya", "Fort", "Pettah", "Slave Island", "Cinnamon Gardens", "Havelock Town", "Kirulapone", "Pamankada", "Kalubowila", "Nedimala", "Attidiya", "Kawdana", "Wattala", "Kelaniya", "Peliyagoda", "Mabole", "Hendala"],
  },
  {
    id: "kathmandu",
    name: "Kathmandu",
    label: "Kathmandu, Nepal",
    country: "Nepal",
    currency: "NPR",
    currencySymbol: "Rs",
    paidFloor: 6500,
    cities: ["Kathmandu", "Lalitpur", "Patan", "Bhaktapur", "Kirtipur", "Madhyapur Thimi", "Thimi", "Budhanilkantha", "Tokha", "Tarakeshwar", "Nagarjun", "Chandragiri", "Dakshinkali", "Kageshwari Manohara", "Gokarneshwar", "Shankharapur", "Suryabinayak", "Changunarayan", "Mahalaxmi", "Godawari", "Bungamati", "Khokana", "Chobhar", "Thankot", "Balaju", "Boudha", "Jorpati", "Kapan", "Dhapasi", "Maharajgunj", "Thamel", "Durbarmarg", "New Baneshwor", "Baneshwor", "Koteshwor", "Tinkune", "Gaushala", "Chabahil", "Kalanki", "Kalimati", "Teku", "Tripureshwor", "Ratnapark", "Putalisadak", "Dillibazar", "Gyaneshwor", "Naxal", "Lazimpat", "Baluwatar", "Sukedhara", "Gongabu", "Samakhusi", "Basundhara", "Dhumbarahi", "Hattigauda", "Satungal", "Naikap", "Balambu", "Matatirtha"],
  },
  {
    // Build -471 (Jeff, 2026-12-22): the Italy + Greece
    // listing build. Jeff opened Italy and Greece for
    // creators and partners and ordered the cities sent to
    // wherever we have creators, made active as an option
    // in the platform — LISTED only, like Pensacola and
    // Tri-Cities before them; NO market goes live. Nine
    // markets join in this group (seven Italy, two Greece),
    // each ONE market with its genuine metro list, a
    // MARKET_COORDS point and COUNTRY_ALIASES entries for
    // the two new countries. Each carries the EUR override
    // in the Dublin/Paris shape (Builds -127/-128): EUR
    // currency, €45 paid floor, pricing from the existing
    // EUR_PLANS founding book — no new book is created.
    // Money stays Recorded-class only: no Stripe prices
    // exist for the EUR book. All nine start NOT live like
    // every unlaunched market — founding sign-ups only;
    // marketsLive stays 0. The roster is 147 markets. The
    // shared-name discipline was run programmatically
    // against every other market's name and city list
    // before shipping: three deliberate ties, each
    // resolving ambiguous rather than mis-filing, with the
    // country/state hint breaking the tie (the Columbus
    // "London" pattern) — "Venice" (also a Sarasota city),
    // "Florence" (also a Cincinnati city) and "Delta"
    // (also a Vancouver city, in Thessaloniki's list).

    id: "rome",
    name: "Rome",
    label: "Rome, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Rome", "Ostia", "Fiumicino", "Guidonia Montecelio", "Aprilia", "Pomezia", "Tivoli", "Anzio", "Nettuno", "Marino", "Ciampino", "Albano Laziale", "Velletri", "Civitavecchia", "Fregene", "Ladispoli", "Cerveteri", "Frascati", "Grottaferrata", "Ariccia", "Genzano di Roma", "Monterotondo", "Mentana", "Fonte Nuova", "Ardea", "Santa Marinella"],
  },
  {
    id: "milan",
    name: "Milan",
    label: "Milan, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Milan", "Monza", "Sesto San Giovanni", "Cinisello Balsamo", "Rho", "Paderno Dugnano", "Cologno Monzese", "Bollate", "Rozzano", "San Giuliano Milanese", "Segrate", "Pioltello", "Corsico", "Buccinasco", "Trezzano sul Naviglio", "Settimo Milanese", "Legnano", "Cernusco sul Naviglio", "Desio", "Seregno", "Lissone", "Bresso", "Cusano Milanino", "Arese", "Garbagnate Milanese", "Novate Milanese", "Opera", "San Donato Milanese", "Melegnano", "Abbiategrasso", "Magenta"],
  },
  {
    id: "florence",
    name: "Florence",
    label: "Florence, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Florence", "Prato", "Scandicci", "Sesto Fiorentino", "Campi Bisenzio", "Empoli", "Bagno a Ripoli", "Fiesole", "Pontassieve", "Calenzano", "Signa", "Lastra a Signa", "Figline e Incisa Valdarno", "Reggello", "Greve in Chianti", "Barberino Tavarnelle", "San Casciano in Val di Pesa", "Impruneta", "Rignano sull'Arno"],
  },
  {
    id: "naples",
    name: "Naples",
    label: "Naples, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Naples", "Giugliano in Campania", "Torre del Greco", "Pozzuoli", "Casoria", "Castellammare di Stabia", "Afragola", "Marano di Napoli", "Acerra", "Portici", "Ercolano", "Caserta", "Aversa", "Pompei", "Torre Annunziata", "San Giorgio a Cremano", "Melito di Napoli", "Mugnano di Napoli", "Villaricca", "Arzano", "Cardito", "Frattamaggiore", "Qualiano", "Bacoli", "Quarto", "Sant'Antimo"],
  },
  {
    id: "bologna",
    name: "Bologna",
    label: "Bologna, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Bologna", "Casalecchio di Reno", "San Lazzaro di Savena", "Imola", "Castenaso", "Granarolo dell'Emilia", "Pianoro", "Zola Predosa", "Budrio", "Medicina", "Castel San Pietro Terme", "Ozzano dell'Emilia", "Anzola dell'Emilia", "Calderara di Reno", "Crevalcore", "San Giovanni in Persiceto", "Molinella", "Minerbio", "Baricella", "Malalbergo", "Castel Maggiore", "Bentivoglio"],
  },
  {
    id: "turin",
    name: "Turin",
    label: "Turin, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Turin", "Moncalieri", "Nichelino", "Rivoli", "Collegno", "Settimo Torinese", "Grugliasco", "Chieri", "Pinerolo", "Carmagnola", "Venaria Reale", "Alpignano", "Beinasco", "Orbassano", "Trofarello", "La Loggia", "Vinovo", "Candiolo", "None", "Pianezza", "Druento", "San Mauro Torinese", "Borgaro Torinese", "Caselle Torinese", "Leini", "Volpiano"],
  },
  {
    id: "venice",
    name: "Venice",
    label: "Venice, Italy",
    country: "Italy",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Venice", "Mestre", "Marghera", "Chioggia", "Jesolo", "San Donà di Piave", "Mira", "Spinea", "Mirano", "Martellago", "Scorzè", "Dolo", "Camponogara", "Cavallino-Treporti", "Eraclea", "Musile di Piave", "Quarto d'Altino", "Marcon", "Santa Maria di Sala", "Noale", "Salzano", "Fiesso d'Artico", "Vigonovo"],
  },
  {
    id: "athens",
    name: "Athens",
    label: "Athens, Greece",
    country: "Greece",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Athens", "Piraeus", "Peristeri", "Kallithea", "Acharnes", "Nikaia", "Glyfada", "Ilion", "Keratsini", "Chalandri", "Marousi", "Nea Ionia", "Palaio Faliro", "Korydallos", "Agia Paraskevi", "Vyronas", "Galatsi", "Aigaleo", "Nea Smyrni", "Kifisia", "Cholargos", "Papagou", "Vrilissia", "Gerakas", "Pallini", "Rafina", "Artemida", "Markopoulo", "Koropi", "Spata", "Elliniko", "Argyroupoli", "Alimos", "Zografou", "Kaisariani", "Dafni", "Ymittos"],
  },
  {
    id: "thessaloniki",
    name: "Thessaloniki",
    label: "Thessaloniki, Greece",
    country: "Greece",
    currency: "EUR",
    currencySymbol: "€",
    paidFloor: 45,
    cities: ["Thessaloniki", "Kalamaria", "Neapoli-Sykies", "Stavroupoli", "Pavlos Melas", "Ampelokipoi-Menemeni", "Kordelio-Evosmos", "Pylaia-Chortiatis", "Thermi", "Oraiokastro", "Delta", "Chalkidona", "Lagkadas", "Peraia", "Epanomi", "Michaniona", "Sindos", "Diavata", "Kalochori", "Efkarpia", "Pefka", "Asvestochori", "Panorama", "Pylaia", "Triandria", "Toumba"],
  },
];

const MARKET_NAME_ALIASES = {
  "Hampton Roads": "Virginia Beach",
  // Build -491 (Jeff, 2026-12-24): the Birmingham UK market
  // is renamed "West Midlands" (see the roster entry). The
  // old name folds to the new one — the Port Elizabeth ->
  // Gqeberha pattern — so stored records carrying market
  // "Birmingham" and claim links already sent with
  // market=Birmingham keep landing on the renamed market.
  "Birmingham": "West Midlands",
  // Build -346 (Jeff, 2026-12-12): the split-string folds,
  // fixed at the root. The Dec claim-link incident proved
  // the prose strings outreach actually uses ("Dallas-Fort
  // Worth", "Raleigh/The Triangle") were silently dropped
  // by the parser and defaulted to Virginia Beach; these
  // folds make every match, count and display of those
  // strings land on the canonical market. No stored record
  // is rewritten. "Sao Paulo" / "Bogota" are the unaccented
  // spellings of the two Build -346 markets (the resolver
  // does not fold diacritics), and "Port Elizabeth" is
  // Gqeberha's former name (renamed 2021).
  // Build -384 (Jeff, via the Signup Dip audit, 2026-12-13):
  // the Dallas fold REVERSES. "Dallas-Fort Worth" is now the
  // canonical market name (see the roster entry), so the
  // short string folds into the full one — the Hampton Roads
  // pattern — and a Dallas-Fort Worth claim link renders the
  // market's full label instead of a folded "Dallas".
  "Dallas": "Dallas-Fort Worth",
  "Raleigh/The Triangle": "Raleigh",
  "The Triangle": "Raleigh",
  "Sao Paulo": "São Paulo",
  "Bogota": "Bogotá",
  "Port Elizabeth": "Gqeberha",
  // Build -376 (Jeff, 2026-12-13): the unaccented spelling
  // of Medellín, same discipline as "Bogota" above.
  "Medellin": "Medellín",
  // Build -384: server parity for the shorthand strings the
  // client claim parser already resolved (CLAIM_MARKET_
  // ALIASES_173 in public/app.js). The client folded these
  // but the server did not, so a raw string reaching a server
  // path (the claim hook, a typed city) split from the
  // client's answer. Same markets, both sides, now.
  // Build -388 (Jeff, 2026-12-14): Jacksonville's local
  // nickname, same shorthand discipline as "DFW" / "NYC" /
  // "Triangle" below.
  "Jax": "Jacksonville",
  "DFW": "Dallas-Fort Worth",
  "Fort Worth": "Dallas-Fort Worth",
  "NYC": "New York City",
  "New York": "New York City",
  "Triangle": "Raleigh",
};

// Stored records created before the 2026-10-23 rename carry the
// legacy market name. Every match, count and display of a market
// name goes through this so legacy and canonical records behave
// as one market. No stored record is rewritten.
function normalizeMarketName(name) {
  if (typeof name !== "string") return name;
  const t = name.trim();
  if (MARKET_NAME_ALIASES[t]) return MARKET_NAME_ALIASES[t];
  // Display labels are presentation only, but a label pasted or
  // submitted as a market value (Jeff's "Virginia Beach
  // (Hampton Roads)", 2026-10-23) must still land on the
  // canonical market, never a phantom one.
  const byLabel = MARKETS.find((m) => m.label === t);
  if (byLabel) return byLabel.name;
  const bare = t.replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (bare !== t) {
    if (MARKET_NAME_ALIASES[bare]) return MARKET_NAME_ALIASES[bare];
    if (MARKETS.some((m) => m.name === bare)) return bare;
  }
  return t;
}

// Currency by market (Build -89): every market defaults to USD
// ($, $50 paid floor); a market entry may override with its own
// currency code, symbol, and paid floor. Overrides on file
// (Build -118): London + Manchester GBP £40; Toronto + Montreal
// CAD $70; Auckland + Wellington + Christchurch NZD $90.
// (Builds -127/-128): Dublin + Paris + Amsterdam EUR €45;
// (Build -271): Côte d'Azur EUR €45, matching Paris.
// Copenhagen DKK kr 300; Mexico City MXN $900.
// (Build -338, Jeff, 2026-12-12, "All should do local
// currency"): Barcelona + Lisbon EUR €45; Budapest HUF
// Ft 17,000; Seoul KRW ₩65,000; Tokyo JPY ¥8,000; Dubai
// AED 180; Cape Town + Johannesburg + Durban + Pretoria +
// Stellenbosch ZAR R850.
// (Build -346, Jeff, 2026-12-12): São Paulo BRL R$290;
// Bogotá COP $174,000; Gqeberha ZAR R850 (the existing
// ZAR book).
// (Build -460, Jeff, 2026-12-19): the eight India
// markets INR ₹4,500, from the INR founding book Jeff
// set himself the same night.
// (Build -508, Jeff, 2027-01-02): Oslo NOK kr 500,
// from the NOK founding book added in the same build.
const DEFAULT_CURRENCY = { code: "USD", symbol: "$", paidFloor: 50 };
function currencyForMarket(name) {
  if (!name) return { ...DEFAULT_CURRENCY };
  const m = MARKETS.find((x) => x.name === normalizeMarketName(name) || x.id === name);
  if (m && m.currency) {
    return { code: m.currency, symbol: m.currencySymbol || "$", paidFloor: typeof m.paidFloor === "number" ? m.paidFloor : DEFAULT_CURRENCY.paidFloor };
  }
  return { ...DEFAULT_CURRENCY };
}
function paidFloorForMarket(name) {
  return currencyForMarket(name).paidFloor;
}

const TIERS = [
  { id: "Neighbors", label: "Neighbors", min: 500, max: 2000, blurb: "Everyday locals. Comp-only visits." },
  { id: "Locals", label: "Locals", min: 2000, max: 15000, blurb: "Established local voices. Comp visits, first in line for more." },
  { id: "Headliners", label: "Headliners", min: 15000, max: Infinity, blurb: "Top local creators. Comp visits plus first in line for paid cash campaigns." },
];

function tierForFollowers(n) {
  if (n >= 15000) return "Headliners";
  if (n >= 2000) return "Locals";
  if (n >= 500) return "Neighbors";
  return "Neighbors";
}

// The minimum audience to join Magpie (Jeff's ruling, 2026-11-01:
// "500 followers needs to be the minimum everywhere. Everywhere.").
// TOTAL followers, stacked across every platform the creator posts
// on (the same total the tiers run on). Plain-words statement used
// wherever joining requirements are described: "Magpie starts at
// 500 total followers across your platforms."
const MIN_TOTAL_AUDIENCE = 500;

// The 15k+ band was renamed Creators -> Headliners (Jeff, 2026-10-19).
// Records stored before the rename still carry "Creators"; normalize
// wherever a stored band is read so legacy records behave identically.
function normalizeTierBand(b) {
  return b === "Creators" ? "Headliners" : b;
}

// What creators create in (profile builder, launch spec 2026-10-18).
// Lifestyle, Sports and Music added 2026-10-28 (Jeff): every surface
// (join chips, profile editing, Discover chips, preview) reads this
// one list through bootstrap, and every save path validates against
// it, so new values land everywhere at once. "Other" stays last.
// Build -362: the languages a creator speaks and can post in.
// One canonical list by English name: the signup + profile-editor
// picker renders it (via bootstrap), and every save path
// validates against it, so a stored value is always one of these
// exact strings. Optional field, never a completeness gate.
const CREATOR_LANGUAGES = [
  "Afrikaans", "Albanian", "American Sign Language", "Amharic", "Arabic", "Armenian", "Azerbaijani",
  "Basque", "Bengali", "Bosnian", "Bulgarian", "Burmese",
  "Cantonese", "Catalan", "Croatian", "Czech",
  "Danish", "Dutch",
  "English", "Estonian",
  "Farsi (Persian)", "Finnish", "French",
  "Galician", "Georgian", "German", "Greek", "Gujarati",
  "Hausa", "Hebrew", "Hindi", "Hungarian",
  "Icelandic", "Igbo", "Indonesian", "Irish", "Italian",
  "Japanese",
  "Kannada", "Kazakh", "Khmer", "Korean", "Kurdish",
  "Lao", "Latvian", "Lithuanian",
  "Macedonian", "Malay", "Malayalam", "Mandarin", "Marathi", "Mongolian", "Montenegrin",
  "Nepali", "Norwegian",
  "Pashto", "Polish", "Portuguese", "Punjabi",
  "Romanian", "Russian",
  "Serbian", "Sinhala", "Slovak", "Slovenian", "Somali", "Spanish", "Swahili", "Swedish",
  "Tagalog (Filipino)", "Tamil", "Telugu", "Thai", "Turkish",
  "Ukrainian", "Urdu", "Uzbek",
  "Vietnamese",
  "Welsh",
  "Xhosa",
  "Yoruba",
  "Zulu",
];

// Build -366 (Jeff, 2026-12-13): ONE unified topic list for both
// sides. The creator ticks "what I post about" from it; the
// business ticks what it is and what it is looking for from the
// SAME list, the SAME strings, so a match is a shared string and
// no translation table exists. 19 topics + "Other" (with a
// write-in on both sides). CREATOR_CATEGORIES / COMP_CATEGORIES /
// BUSINESS_CATEGORIES are no longer separate vocabularies: they
// are this one list, kept as names because older call sites read
// them, and every picker reads the one list through bootstrap.
const TOPIC_CATEGORIES = [
  "Food & Drink", "Coffee & Bakeries", "Bars & Nightlife", "Beauty & Hair",
  "Spa & Wellness", "Fitness", "Health & Medical", "Shopping & Retail",
  "Fashion & Style", "Things To Do & Events", "Hotels & Travel", "Home Services",
  "Cars & Auto", "Pets", "Family & Kids", "Sports", "Music",
  "Gaming & Tech", "Local Life", "Other",
];
const CREATOR_CATEGORIES = TOPIC_CATEGORIES;

// Build -366 fold-in table (fixed, Jeff-approved 2026-12-13): every
// value the three retired lists could store folds to exactly one
// topic. Used by canonicalFromList (fold-on-read, so stored records
// render and match folded before the one-time migration pass runs),
// by server validation on save, and by the migration pass itself
// (POST /api/admin/repairs/categories). Dedupe after folding; no
// record loses a topic it honestly had.
const TOPIC_FOLD = {
  // retired creator ticks
  "Nightlife": "Bars & Nightlife",
  "Beauty & Grooming": "Beauty & Hair",
  "Fitness & Wellness": "Fitness",
  "Health & Wellness": "Spa & Wellness",
  "Retail & Shopping": "Shopping & Retail",
  "Attractions & Events": "Things To Do & Events",
  "Local Services": "Local Life",
  "Lifestyle": "Local Life",
  // retired business picks
  "Restaurant": "Food & Drink",
  "Coffee & Bakery": "Coffee & Bakeries",
  "Brewery & Winery": "Bars & Nightlife",
  "Bar": "Bars & Nightlife",
  "Salon & Barbershop": "Beauty & Hair",
  "Fitness Studio": "Fitness",
  "Medical & Dental": "Health & Medical",
  "Retail": "Shopping & Retail",
  "Attraction": "Things To Do & Events",
  "Entertainment & Events": "Things To Do & Events",
  "Hotel & Stay": "Hotels & Travel",
  "Auto Services": "Cars & Auto",
  "Pet Services": "Pets",
  "Professional Services": "Local Life",
  "Nonprofit": "Local Life",
  // retired comp ticks
  "Restaurant meals": "Food & Drink",
  "Drinks & nightlife": "Bars & Nightlife",
  "Beauty services": "Beauty & Hair",
  "Fitness classes & passes": "Fitness",
  "Health & wellness services": "Spa & Wellness",
  "Retail products": "Shopping & Retail",
  "Attractions & experiences": "Things To Do & Events",
};
// Fold one stored value to its topic, or return the value itself
// when it already is a topic (or null when it is neither).
function foldTopic(value) {
  const c = canonicalFromList(value, TOPIC_CATEGORIES);
  return c;
}

// Build -366 nearby-beats map on the one list (symmetric): a
// nearby beat is worth less than an exact shared topic in both
// matching engines (fit.js 20 of 36, match.js 55 of 100).
const TOPIC_NEARBY = {
  "Food & Drink": ["Coffee & Bakeries", "Bars & Nightlife"],
  "Coffee & Bakeries": ["Food & Drink"],
  "Bars & Nightlife": ["Food & Drink", "Music"],
  "Beauty & Hair": ["Spa & Wellness", "Fashion & Style"],
  "Spa & Wellness": ["Beauty & Hair", "Fitness", "Health & Medical"],
  "Fitness": ["Spa & Wellness", "Health & Medical", "Sports"],
  "Health & Medical": ["Spa & Wellness", "Fitness"],
  "Shopping & Retail": ["Fashion & Style"],
  "Fashion & Style": ["Beauty & Hair", "Shopping & Retail"],
  "Things To Do & Events": ["Hotels & Travel", "Music", "Sports", "Family & Kids"],
  "Hotels & Travel": ["Things To Do & Events"],
  "Home Services": ["Local Life"],
  "Cars & Auto": ["Local Life"],
  "Pets": ["Family & Kids", "Local Life"],
  "Family & Kids": ["Things To Do & Events", "Local Life", "Pets"],
  "Sports": ["Fitness", "Things To Do & Events"],
  "Music": ["Things To Do & Events", "Bars & Nightlife", "Gaming & Tech"],
  "Gaming & Tech": ["Music"],
  "Local Life": ["Home Services", "Cars & Auto", "Family & Kids", "Pets"],
  "Other": [],
};

// What the creator does off-platform (profile builder, Jeff,
// 2026-10-22: the realtor layer). Optional everyday-language
// self-description; it never gates completeness, offers, or tiers.
// Reduced 2026-10-28 (Jeff) to the three values that carry product
// behavior or identity: "Real estate agent" flags a realtor profile
// (neighborhood tags, brokerage attribution, listing proof sheet),
// "Student" pairs with the university/campus fields, and
// "Photographer / videographer" is a creator-type role. The themes
// the old everyday values named are expressed through CREATOR_
// CATEGORIES now ("What you create in"), Family & parenting
// included via Lifestyle.
const PROFESSIONS = [
  "Real estate agent", "Student", "Photographer / videographer",
];
// Values retired from the offered list on 2026-10-28. They remain
// VALID stored values: cleanProfession keeps accepting them so a
// profile saved with one loads, displays and re-saves untouched.
// They are never offered to new selections (bootstrap ships only
// PROFESSIONS).
const LEGACY_PROFESSIONS = [
  "Food & drink", "Beauty & style", "Fitness & wellness",
  "Family & parenting", "Other",
];
const REALTOR_PROFESSION = "Real estate agent";

// Build -366: comp picks and business picks are the one topic
// list too (see TOPIC_CATEGORIES above). These names remain as
// aliases so existing call sites keep reading the one list.
const COMP_CATEGORIES = TOPIC_CATEGORIES;

const BUSINESS_CATEGORIES = TOPIC_CATEGORIES;

// Taxonomy string integrity (Jeff, 2026-10-28): category values
// must match the canonical lists byte-for-byte on every surface.
// COMP_CATEGORIES once spelled its last-but-one value "Local
// services" while the creator and business lists use "Local
// Services"; the comp list now uses the same spelling, and every
// write/read path canonicalizes through canonicalFromList, which
// matches case-insensitively (and collapses whitespace) so a
// legacy stored variant like "Local services" still validates,
// still saves as the canonical string, and still matches Discover
// filters instead of silently dropping or going unfilterable.
function canonicalFromList(value, list) {
  if (typeof value !== "string") return null;
  const norm = (s) => s.trim().replace(/\s+/g, " ").toLowerCase();
  const v = norm(value);
  if (!v) return null;
  for (const item of list || []) if (norm(item) === v) return item;
  // Build -366 fold-on-read: when the target list is the unified
  // topic list, a retired-list string folds to its topic instead
  // of failing validation, so stored records keep working before
  // the migration pass rewrites them.
  if (Array.isArray(list) && list.includes("Gaming & Tech") && list.includes("Local Life")) {
    for (const [oldValue, topic] of Object.entries(TOPIC_FOLD)) {
      if (norm(oldValue) === v && list.includes(topic)) return topic;
    }
  }
  return null;
}

// Three plans (Jeff, 2026-10-19; FOUNDING structure locked
// 2026-10-26). Prices below are FOUNDING rates: a founding business
// keeps its rate while the plan stays active; later cohorts step
// up. Every plan carries the $100 founding credit on the first
// month (first month $99 / $249 / $499). Month to month,
// cancel anytime. No per-location charge. Unused visits roll into
// the next month and expire at the end of that month (one month of
// carry max; see planAllowanceFor in router.js). Content rights
// follow the VISIT and the LICENSE, never the plan (rights model
// adopted 2026-10-21, license standardized 2026-10-26): a comp
// visit is native sharing only on every plan; a paid booking
// includes one standard license of 90 days of repost + paid ad
// use; a comped post can be licensed the same way at the creator's
// listed licensing fee, with the creator's approval. Paid bookings
// and licensing are available on every plan; Growth is the tier
// built for paid work and reuse (license library, priority
// access). Scale is the volume tier, with more bookings and
// the quarterly hero feature.
const PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 199,
    foundingCredit: 100,
    firstMonthPriceMonthly: 99,
    minMonths: 0,
    visitsPerMonth: 5,
    features: [
      "Browse the roster, send comp offers",
      "Up to 5 bookings / month",
      "Unused bookings roll over one month",
      "Post tracking + results",
      "Track the ROI on every booking, on a live receipt.",
      "Share comp posts inside Instagram, creator tagged",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 349,
    foundingCredit: 100,
    firstMonthPriceMonthly: 249,
    minMonths: 0,
    visitsPerMonth: 10,
    features: [
      "Browse the roster, send comp offers",
      "Up to 10 bookings / month",
      "Unused bookings roll over one month",
      "Post tracking + results",
      "Track the ROI on every booking, on a live receipt.",
      "Paid bookings at creators' listed rates",
      "Paid bookings include the 90-day license: repost the post, run it as an ad",
      "Every license tracked in one library, with its end date",
      "Priority access to the creators you license",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 599,
    foundingCredit: 100,
    firstMonthPriceMonthly: 499,
    minMonths: 0,
    visitsPerMonth: 20,
    features: [
      "Everything in Growth, at full scale",
      "Up to 20 bookings / month",
      "Unused bookings roll over one month",
      "Campaign calendar for slow days and launches",
      "Monthly paid budget, set by you",
      "One featured creator feature per quarter",
      "Monthly results report in plain English",
      "Track the ROI on every booking, on a live receipt.",
    ],
  },
];

// Build -103 (Tier 3 item 16): the London GBP founding price
// book — Jeff-approved 2026-11-02: £149/£269/£549 plus VAT, a
// £75 founding credit (first months £74/£194/£474), month to
// month, founding rate held while the plan stays active,
// unused visits roll one month. London is sold ONLY through
// Magpie's UK launch partner (the partner remits VAT on the
// full price; these figures are ex-VAT). PLANS above stay the
// USD constants the public side reads — this book is ledger
// and Admin data, reached through planBookFor(currency). Plan
// ids are the SAME in both books: an id never names two
// different products, only two currencies of one product. No
// Stripe prices exist for this book and none may be created
// from it: London money enters as Recorded-class only.
const GBP_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 149,
    foundingCredit: 75,
    firstMonthPriceMonthly: 74,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT. Sold through Magpie's UK launch partner.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 269,
    foundingCredit: 75,
    firstMonthPriceMonthly: 194,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT. Sold through Magpie's UK launch partner.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 549,
    foundingCredit: 75,
    firstMonthPriceMonthly: 474,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT. Sold through Magpie's UK launch partner.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -118 (2026-11-03, Jeff: "make Canada England New
// Zealand translate to their currency"): the NZD and CAD
// founding books, converted from the USD canon at the spot
// rates of 2026-11-03 and rounded to clean local price points
// the London way (tiers end in 9, just under the straight
// conversion; floor and credit land on clean 5s/10s).
//   NZD — USD/NZD 1.78 (NZD/USD spot 0.5626): $50 floor ->
//   NZ$90 (89.0 at rate); $100 credit -> NZ$175 (178 at rate);
//   tiers $199/$349/$699 -> NZ$349 / NZ$619 / NZ$1,239
//   (354.2 / 621.2 / 1,244.2 at rate). First months are price
//   minus credit: NZ$174 / NZ$444 / NZ$1,064.
//   CAD — USD/CAD 1.40 (spot 1.397): $50 floor -> CA$70 and
//   $100 credit -> CA$140, both exact at rate; tiers ->
//   CA$279 / CA$489 / CA$979 (278.6 / 488.6 / 978.6 at rate).
//   First months: CA$139 / CA$349 / CA$839.
// Same contract as the GBP book: plan ids are shared across
// books, prices are ledger and Admin data, and NO Stripe
// prices exist for these books or may be created from them —
// no market is live for money (Jeff, 2026-11-03), and NZ /
// Canada money enters as Recorded-class only until a local
// partner rail exists.
const NZD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 349,
    foundingCredit: 175,
    firstMonthPriceMonthly: 174,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus GST where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 619,
    foundingCredit: 175,
    firstMonthPriceMonthly: 444,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 1239,
    foundingCredit: 175,
    firstMonthPriceMonthly: 1064,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const AUD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 299,
    foundingCredit: 150,
    firstMonthPriceMonthly: 149,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus GST where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 529,
    foundingCredit: 150,
    firstMonthPriceMonthly: 379,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 1059,
    foundingCredit: 150,
    firstMonthPriceMonthly: 909,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const CAD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 279,
    foundingCredit: 140,
    firstMonthPriceMonthly: 139,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus applicable taxes.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 489,
    foundingCredit: 140,
    firstMonthPriceMonthly: 349,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 979,
    foundingCredit: 140,
    firstMonthPriceMonthly: 839,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -128 (Jeff, 2026-11-04, expansion ruling: "Currency:
// do it properly NOW, per city, as part of the market adds"):
// the EUR, DKK and MXN founding books, converted from the USD
// canon at the spot rates of 2026-11-03/04 and rounded to
// clean local price points the London way (tiers end in 9,
// just under the straight conversion; floor and credit land
// on clean points).
//   EUR — USD/EUR 0.895 (ECB reference, 2026-11-03): $50
//   floor -> EUR 45 (44.8 at rate); $100 credit -> EUR 85;
//   tiers $199/$349/$699 -> EUR 179 / 309 / 619 (178.1 /
//   312.4 / 625.6 at rate). First months: 94 / 224 / 534.
//   Serves Dublin, Paris, Amsterdam and Côte d'Azur.
//   DKK — USD/DKK 6.685 (ECB reference, 2026-11-03):
//   Denmark is NOT in the euro, so Copenhagen's proper local
//   book is kroner: $50 floor -> kr 300 (334.3 at rate, the
//   clean point under); $100 credit -> kr 650; tiers ->
//   kr 1,299 / 2,299 / 4,599 (1,330.3 / 2,333.1 / 4,672.6 at
//   rate). First months: 649 / 1,649 / 3,949.
//   MXN — USD/MXN 18.6 (2026-11-03): $50 floor -> $900
//   (930 at rate, the clean point under); $100 credit ->
//   $1,750; tiers -> $3,699 / 6,449 / 12,999 (3,701.4 /
//   6,491.4 / 13,001.4 at rate). First months: 1,949 /
//   4,699 / 11,249.
// Same contract as every non-USD book: plan ids are shared
// across books, prices are ledger and Admin data, and NO
// Stripe prices exist for these books or may be created from
// them — no market is live for money (Jeff, 2026-11-03), and
// EUR / DKK / MXN money enters as Recorded-class only until a
// local partner rail exists.
const EUR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 179,
    foundingCredit: 85,
    firstMonthPriceMonthly: 94,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 309,
    foundingCredit: 85,
    firstMonthPriceMonthly: 224,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 619,
    foundingCredit: 85,
    firstMonthPriceMonthly: 534,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const DKK_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 1299,
    foundingCredit: 650,
    firstMonthPriceMonthly: 649,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT (moms) where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 2299,
    foundingCredit: 650,
    firstMonthPriceMonthly: 1649,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT (moms) where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 4599,
    foundingCredit: 650,
    firstMonthPriceMonthly: 3949,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT (moms) where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -508 (Jeff, 2027-01-02): the Oslo NOK founding
// price book — the USD founding book (PLANS) carried at
// the krone rate: kr 2,099/3,699/6,299 plus VAT (mva), a
// kr 1,050 founding credit (first months kr 1,049/2,649/
// 5,249), month to month, founding rate held while the
// plan stays active, unused visits roll one month. Plan
// ids are the SAME in every book: an id never names two
// different products, only two currencies of one product.
// No Stripe prices exist for this book and none may be
// created from it: Oslo money enters as Recorded-class
// only.
const NOK_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 2099,
    foundingCredit: 1050,
    firstMonthPriceMonthly: 1049,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT (mva) where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 3699,
    foundingCredit: 1050,
    firstMonthPriceMonthly: 2649,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT (mva) where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 6299,
    foundingCredit: 1050,
    firstMonthPriceMonthly: 5249,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT (mva) where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const MXN_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 3699,
    foundingCredit: 1750,
    firstMonthPriceMonthly: 1949,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus IVA where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 6449,
    foundingCredit: 1750,
    firstMonthPriceMonthly: 4699,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus IVA where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 12999,
    foundingCredit: 1750,
    firstMonthPriceMonthly: 11249,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus IVA where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -338 (Jeff, 2026-12-12: "All should do local
// currency"): the HUF, KRW, JPY, AED and ZAR founding books,
// converted from the USD canon at the December 2026 market
// rates stated below and rounded to clean local price points
// the London way (tiers end in 9 or a clean hundred/thousand;
// floor and credit land on clean points).
//   HUF — USD/HUF 341 (exchange-rates.org / OANDA,
//   2026-12-12; Dec 11 close 341.07): $50 floor -> Ft 17,000
//   (17,050 at rate); $100 credit -> Ft 34,000; tiers
//   $199/$349/$699 -> Ft 67,900 / 118,900 / 237,900 (67,859 /
//   118,909 / 238,359 at rate). First months are price minus
//   credit: Ft 33,900 / 84,900 / 203,900. Serves Budapest.
//   KRW — USD/KRW 1,325 (ECB reference 1,325.5, 2026-12-11).
//   ZERO-DECIMAL currency: whole units only. $50 floor ->
//   ₩65,000 (66,250 at rate); $100 credit -> ₩130,000; tiers
//   -> ₩259,000 / 459,000 / 919,000 (263,675 / 462,425 /
//   926,175 at rate). First months: ₩129,000 / 329,000 /
//   789,000. Serves Seoul.
//   JPY — USD/JPY 161.2 (ECB reference, 2026-12-11).
//   ZERO-DECIMAL currency: whole units only. $50 floor ->
//   ¥8,000 (8,060 at rate); $100 credit -> ¥16,000; tiers ->
//   ¥31,900 / 55,900 / 111,900 (32,079 / 56,259 / 112,679 at
//   rate). First months: ¥15,900 / 39,900 / 95,900. Serves
//   Tokyo.
//   AED — USD/AED 3.6725 (Central Bank of the UAE peg, held
//   since 1997): $50 floor -> AED 180 (183.6 at rate); $100
//   credit -> AED 350; tiers -> AED 729 / 1,279 / 2,549
//   (730.8 / 1,281.7 / 2,567.1 at rate). First months: AED
//   379 / 929 / 2,199. Serves Dubai.
//   ZAR — USD/ZAR 17.47 (ECB reference 17.4730, 2026-12-11):
//   $50 floor -> R850 (873.5 at rate); $100 credit -> R1,700;
//   tiers -> R3,449 / 6,099 / 12,199 (3,476.5 / 6,097.0 /
//   12,211.5 at rate). First months: R1,749 / 4,399 /
//   10,499. Serves Cape Town, Johannesburg, Durban, Pretoria
//   and Stellenbosch.
// Same contract as every non-USD book: plan ids are shared
// across books, prices are ledger and Admin data, and NO
// Stripe prices exist for these books or may be created from
// them — no market is live for money on these books, and
// HUF / KRW / JPY / AED / ZAR money enters as Recorded-class
// only until a local partner rail exists.
const HUF_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 67900,
    foundingCredit: 34000,
    firstMonthPriceMonthly: 33900,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 118900,
    foundingCredit: 34000,
    firstMonthPriceMonthly: 84900,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 237900,
    foundingCredit: 34000,
    firstMonthPriceMonthly: 203900,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const KRW_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 259000,
    foundingCredit: 130000,
    firstMonthPriceMonthly: 129000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 459000,
    foundingCredit: 130000,
    firstMonthPriceMonthly: 329000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 919000,
    foundingCredit: 130000,
    firstMonthPriceMonthly: 789000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const JPY_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 31900,
    foundingCredit: 16000,
    firstMonthPriceMonthly: 15900,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus consumption tax where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 55900,
    foundingCredit: 16000,
    firstMonthPriceMonthly: 39900,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus consumption tax where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 111900,
    foundingCredit: 16000,
    firstMonthPriceMonthly: 95900,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus consumption tax where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const AED_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 729,
    foundingCredit: 350,
    firstMonthPriceMonthly: 379,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1279,
    foundingCredit: 350,
    firstMonthPriceMonthly: 929,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2549,
    foundingCredit: 350,
    firstMonthPriceMonthly: 2199,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const ZAR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 3449,
    foundingCredit: 1700,
    firstMonthPriceMonthly: 1749,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 6099,
    foundingCredit: 1700,
    firstMonthPriceMonthly: 4399,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 12199,
    foundingCredit: 1700,
    firstMonthPriceMonthly: 10499,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -346 (Jeff, 2026-12-12): the São Paulo BRL founding
// price book, in the Build -338 Canada pattern: converted
// from the USD canon at the stated fixed rate 1 USD = 5.75
// BRL (spot 2026-12-12: Finnhub 5.7448, xe 5.7528) and
// rounded to clean local price points: $50 floor -> R$290
// (287.50 at rate); $100 credit -> R$575 (exact at rate);
// tiers $199/$349/$699 -> R$1,149 / R$2,009 / R$4,019
// (1,144.25 / 2,006.75 / 4,019.25 at rate). First months
// are price minus credit: R$574 / R$1,434 / R$3,444. Same
// contract as every local book: plan ids are shared across
// books, prices are ledger and Admin data, and NO Stripe
// prices exist for this book or may be created from it —
// São Paulo money enters as Recorded-class only.
const BRL_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 1149,
    foundingCredit: 575,
    firstMonthPriceMonthly: 574,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus applicable taxes.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 2009,
    foundingCredit: 575,
    firstMonthPriceMonthly: 1434,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 4019,
    foundingCredit: 575,
    firstMonthPriceMonthly: 3444,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -346 (Jeff, 2026-12-12): the Bogotá COP founding
// price book, in the Build -338 Canada pattern: converted
// from the USD canon at the stated fixed rate 1 USD =
// 3,488 COP (Finnhub spot 2026-12-12: 3,487.64) and rounded
// to clean local price points (thousands): $50 floor ->
// $174,000 (174,400 at rate); $100 credit -> $348,000
// (348,800 at rate); tiers $199/$349/$699 -> $694,000 /
// $1,217,000 / $2,438,000 (694,112 / 1,217,312 / 2,438,112
// at rate). First months are price minus credit: $346,000
// / $869,000 / $2,090,000. Same contract as every local
// book: plan ids are shared across books, prices are
// ledger and Admin data, and NO Stripe prices exist for
// this book or may be created from it — Bogotá money
// enters as Recorded-class only.
const COP_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 694000,
    foundingCredit: 348000,
    firstMonthPriceMonthly: 346000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus applicable taxes.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1217000,
    foundingCredit: 348000,
    firstMonthPriceMonthly: 869000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2438000,
    foundingCredit: 348000,
    firstMonthPriceMonthly: 2090000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus applicable taxes.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -401 (Jeff, 2026-12-15): the Singapore SGD founding
// price book. Unlike the converted books above, these tiers
// are NOT an FX conversion of the USD canon: Jeff set them
// himself as clean local numbers — S$250 / S$450 / S$900 a
// month for 5 / 10 / 20 creator visits, month to month,
// unused visits roll one month. The founding credit mirrors
// the USD book's $100 shape in SGD: S$100 off, so first
// months are price minus credit: S$150 / S$350 / S$800. The
// $50 paid floor lands at S$65 (USD/SGD ~1.29, the clean
// local point; the floor lives on the market record above).
// Same contract as every local book: plan ids are shared
// across books, prices are ledger and Admin data, and NO
// Stripe prices exist for this book or may be created from
// it — Singapore money enters as Recorded-class only until
// a local partner rail exists.
const SGD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 250,
    foundingCredit: 100,
    firstMonthPriceMonthly: 150,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus GST where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 450,
    foundingCredit: 100,
    firstMonthPriceMonthly: 350,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 900,
    foundingCredit: 100,
    firstMonthPriceMonthly: 800,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -460 (Jeff, 2026-12-19): the India INR founding
// price book. Like the Singapore book, these tiers are
// NOT an FX conversion of the USD canon: Jeff set them
// himself for India — ₹4,999 / ₹9,999 / ₹19,999 a month
// for 5 / 10 / 20 creator visits, a ₹2,000 founding
// credit (₹2,000 off the first months, encoded the USD
// book's way: foundingCredit 2000, first months are
// price minus credit: ₹2,999 / ₹7,999 / ₹17,999),
// Month to month, unused visits roll one month.
// Creators keep 97% and set their own rates, unchanged.
// The $50 paid floor lands at ₹4,500 (USD/INR ~92.4,
// the clean local point; the floor lives on the market
// records above). Jeff's rationale, recorded the same
// night: win on volume. Same contract as every local
// book: plan ids are shared across books, prices are
// ledger and Admin data, and NO Stripe prices exist
// for this book or may be created from it — India money
// enters as Recorded-class only until a local rail
// (UPI) exists.
const INR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 4999,
    foundingCredit: 2000,
    firstMonthPriceMonthly: 2999,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus GST where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 9999,
    foundingCredit: 2000,
    firstMonthPriceMonthly: 7999,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 19999,
    foundingCredit: 2000,
    firstMonthPriceMonthly: 17999,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus GST where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the THB founding book for the
// Christmas-map markets pricing in THB. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/THB ~31.3: tiers 6,229 / 10,924 / 18,749 at rate; $100 credit -> ฿3,130 at rate, lands on ฿3,100; $50 floor -> ฿1,565 at rate, lands on ฿1,550.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const THB_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 6219,
    foundingCredit: 3100,
    firstMonthPriceMonthly: 3119,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 10919,
    foundingCredit: 3100,
    firstMonthPriceMonthly: 7819,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 18749,
    foundingCredit: 3100,
    firstMonthPriceMonthly: 15649,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the MYR founding book for the
// Christmas-map markets pricing in MYR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/MYR ~4.1: tiers 816 / 1,431 / 2,456 at rate; credit RM410 at rate -> RM400; floor RM205 at rate -> RM200.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const MYR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 809,
    foundingCredit: 400,
    firstMonthPriceMonthly: 409,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1429,
    foundingCredit: 400,
    firstMonthPriceMonthly: 1029,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2449,
    foundingCredit: 400,
    firstMonthPriceMonthly: 2049,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the IDR founding book for the
// Christmas-map markets pricing in IDR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/IDR ~16,700: tiers Rp3,323,300 / Rp5,828,300 / Rp10,003,300 at rate; credit Rp1,670,000 at rate -> Rp1,500,000; floor Rp835,000 at rate -> Rp800,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const IDR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 3299000,
    foundingCredit: 1500000,
    firstMonthPriceMonthly: 1799000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 5799000,
    foundingCredit: 1500000,
    firstMonthPriceMonthly: 4299000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 9999000,
    foundingCredit: 1500000,
    firstMonthPriceMonthly: 8499000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the VND founding book for the
// Christmas-map markets pricing in VND. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/VND ~25,000 (the site's own conversion rate): tiers ₫4,975,000 / ₫8,725,000 / ₫14,975,000 at rate; credit and floor land exact at rate (₫2,500,000 / ₫1,250,000). VND is a zero-decimal currency in Stripe.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const VND_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 4950000,
    foundingCredit: 2500000,
    firstMonthPriceMonthly: 2450000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 8690000,
    foundingCredit: 2500000,
    firstMonthPriceMonthly: 6190000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 14900000,
    foundingCredit: 2500000,
    firstMonthPriceMonthly: 12400000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the ILS founding book for the
// Christmas-map markets pricing in ILS. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/ILS ~3.1 (the site's own conversion rate): tiers ₪617 / ₪1,082 / ₪1,857 at rate; credit ₪310 at rate -> ₪300; floor ₪155 at rate -> ₪150.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const ILS_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 619,
    foundingCredit: 300,
    firstMonthPriceMonthly: 319,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1079,
    foundingCredit: 300,
    firstMonthPriceMonthly: 779,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 1849,
    foundingCredit: 300,
    firstMonthPriceMonthly: 1549,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the EGP founding book for the
// Christmas-map markets pricing in EGP. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/EGP ~47.5: tiers E£9,453 / E£16,578 / E£28,453 at rate; credit E£4,750 at rate -> E£4,500; floor E£2,375 at rate -> E£2,400.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const EGP_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 9449,
    foundingCredit: 4500,
    firstMonthPriceMonthly: 4949,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 16549,
    foundingCredit: 4500,
    firstMonthPriceMonthly: 12049,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 28449,
    foundingCredit: 4500,
    firstMonthPriceMonthly: 23949,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the TRY founding book for the
// Christmas-map markets pricing in TRY. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/TRY ~42.5: tiers ₺8,458 / ₺14,833 / ₺25,458 at rate; credit ₺4,250 at rate -> ₺4,000; floor ₺2,125 at rate -> ₺2,100.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const TRY_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 8449,
    foundingCredit: 4000,
    firstMonthPriceMonthly: 4449,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 14799,
    foundingCredit: 4000,
    firstMonthPriceMonthly: 10799,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 25449,
    foundingCredit: 4000,
    firstMonthPriceMonthly: 21449,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the QAR founding book for the
// Christmas-map markets pricing in QAR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/QAR ~3.64 (pegged): tiers 724 / 1,270 / 2,180 at rate; credit 364 at rate -> 350 (the AED book's point); floor 182 at rate -> 180 (the AED floor).
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const QAR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 719,
    foundingCredit: 350,
    firstMonthPriceMonthly: 369,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1269,
    foundingCredit: 350,
    firstMonthPriceMonthly: 919,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2179,
    foundingCredit: 350,
    firstMonthPriceMonthly: 1829,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -498 (Jeff, 2026-12-28): the MRU founding book for
// Mauritania. Crew conversion of the USD canon at spot, the
// Build -118 way: USD/MRU ~39.7: tiers 7,900 / 13,854 / 23,780
// at rate; credit 3,970 at rate -> 3,900; floor 1,985 at rate
// -> 1,950.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const MRU_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 7899,
    foundingCredit: 3900,
    firstMonthPriceMonthly: 3999,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 13849,
    foundingCredit: 3900,
    firstMonthPriceMonthly: 9949,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 23779,
    foundingCredit: 3900,
    firstMonthPriceMonthly: 19879,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the SAR founding book for the
// Christmas-map markets pricing in SAR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/SAR ~3.75 (pegged): tiers 746 / 1,309 / 2,246 at rate; credit 375 at rate -> 350; floor 188 at rate -> 190.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const SAR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 739,
    foundingCredit: 350,
    firstMonthPriceMonthly: 389,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1299,
    foundingCredit: 350,
    firstMonthPriceMonthly: 949,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2239,
    foundingCredit: 350,
    firstMonthPriceMonthly: 1889,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the JOD founding book for the
// Christmas-map markets pricing in JOD. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/JOD ~0.709 (pegged): tiers 141 / 247 / 425 at rate; credit 71 at rate -> 70; floor 35 at rate -> 35.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const JOD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 139,
    foundingCredit: 70,
    firstMonthPriceMonthly: 69,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 239,
    foundingCredit: 70,
    firstMonthPriceMonthly: 169,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 419,
    foundingCredit: 70,
    firstMonthPriceMonthly: 349,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the OMR founding book for the
// Christmas-map markets pricing in OMR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/OMR ~0.385 (pegged): tiers 77 / 134 / 231 at rate; credit 39 at rate -> 40; floor 19 at rate -> 20.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const OMR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 79,
    foundingCredit: 40,
    firstMonthPriceMonthly: 39,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 139,
    foundingCredit: 40,
    firstMonthPriceMonthly: 99,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 229,
    foundingCredit: 40,
    firstMonthPriceMonthly: 189,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the BHD founding book for the
// Christmas-map markets pricing in BHD. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/BHD ~0.376 (pegged): tiers 75 / 131 / 225 at rate; credit 38 at rate -> 40; floor 19 at rate -> 20.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const BHD_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 79,
    foundingCredit: 40,
    firstMonthPriceMonthly: 39,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 129,
    foundingCredit: 40,
    firstMonthPriceMonthly: 89,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 229,
    foundingCredit: 40,
    firstMonthPriceMonthly: 189,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the LBP founding book for the
// Christmas-map markets pricing in LBP. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/LBP ~89,500 (the official rate): tiers LBP 17,810,500 / 31,235,500 / 53,610,500 at rate; credit LBP 8,950,000 at rate -> 9,000,000; floor LBP 4,475,000 at rate -> 4,500,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const LBP_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 17500000,
    foundingCredit: 9000000,
    firstMonthPriceMonthly: 8500000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 31000000,
    foundingCredit: 9000000,
    firstMonthPriceMonthly: 22000000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 53500000,
    foundingCredit: 9000000,
    firstMonthPriceMonthly: 44500000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the PKR founding book for the
// Christmas-map markets pricing in PKR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/PKR ~278: tiers Rs 55,322 / Rs 97,022 / Rs 166,522 at rate; credit Rs 27,800 at rate -> Rs 25,000; floor Rs 13,900 at rate -> Rs 14,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const PKR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 54999,
    foundingCredit: 25000,
    firstMonthPriceMonthly: 29999,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 96999,
    foundingCredit: 25000,
    firstMonthPriceMonthly: 71999,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 166499,
    foundingCredit: 25000,
    firstMonthPriceMonthly: 141499,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the BDT founding book for the
// Christmas-map markets pricing in BDT. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/BDT ~122: tiers ৳24,278 / ৳42,578 / ৳73,078 at rate; credit ৳12,200 at rate -> ৳12,000; floor ৳6,100 at rate -> ৳6,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const BDT_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 23999,
    foundingCredit: 12000,
    firstMonthPriceMonthly: 11999,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 42499,
    foundingCredit: 12000,
    firstMonthPriceMonthly: 30499,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 72999,
    foundingCredit: 12000,
    firstMonthPriceMonthly: 60999,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the LKR founding book for the
// Christmas-map markets pricing in LKR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/LKR ~300: tiers Rs 59,700 / Rs 104,700 / Rs 179,700 at rate; credit and floor land near-exact at rate (Rs 30,000 / Rs 15,000).
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const LKR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 59900,
    foundingCredit: 30000,
    firstMonthPriceMonthly: 29900,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 104900,
    foundingCredit: 30000,
    firstMonthPriceMonthly: 74900,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 179900,
    foundingCredit: 30000,
    firstMonthPriceMonthly: 149900,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the NPR founding book for the
// Christmas-map markets pricing in NPR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/NPR ~133 (the site's own conversion rate): tiers Rs 26,467 / Rs 46,417 / Rs 79,667 at rate; credit Rs 13,300 at rate -> Rs 13,000; floor Rs 6,650 at rate -> Rs 6,500.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const NPR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 26499,
    foundingCredit: 13000,
    firstMonthPriceMonthly: 13499,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 46499,
    foundingCredit: 13000,
    firstMonthPriceMonthly: 33499,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 79499,
    foundingCredit: 13000,
    firstMonthPriceMonthly: 66499,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the KHR founding book for the
// Christmas-map markets pricing in KHR. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/KHR ~4,000: tiers ៛796,000 / ៛1,396,000 / ៛2,396,000 at rate; credit and floor land exact at rate (៛400,000 / ៛200,000).
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const KHR_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 795000,
    foundingCredit: 400000,
    firstMonthPriceMonthly: 395000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 1395000,
    foundingCredit: 400000,
    firstMonthPriceMonthly: 995000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 2395000,
    foundingCredit: 400000,
    firstMonthPriceMonthly: 1995000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the MMK founding book for the
// Christmas-map markets pricing in MMK. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/MMK ~2,100 (the official rate): tiers K 417,900 / K 732,900 / K 1,257,900 at rate; credit K 210,000 at rate -> K 200,000; floor K 105,000 at rate -> K 100,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const MMK_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 415000,
    foundingCredit: 200000,
    firstMonthPriceMonthly: 215000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 730000,
    foundingCredit: 200000,
    firstMonthPriceMonthly: 530000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 1250000,
    foundingCredit: 200000,
    firstMonthPriceMonthly: 1050000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the LAK founding book for the
// Christmas-map markets pricing in LAK. Crew conversion of the
// USD canon at spot, the Build -118 way: USD/LAK ~21,500: tiers ₭4,278,500 / ₭7,503,500 / ₭12,878,500 at rate; credit ₭2,150,000 at rate -> ₭2,000,000; floor ₭1,075,000 at rate -> ₭1,000,000.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const LAK_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 4250000,
    foundingCredit: 2000000,
    firstMonthPriceMonthly: 2250000,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 7490000,
    foundingCredit: 2000000,
    firstMonthPriceMonthly: 5490000,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 12850000,
    foundingCredit: 2000000,
    firstMonthPriceMonthly: 10850000,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
// Build -468 (Jeff, 2026-12-21): the BND founding book for the
// Christmas-map markets pricing in BND. Crew conversion of the
// USD canon at spot, the Build -118 way: the Brunei dollar is pegged 1:1 to the Singapore dollar, so this book mirrors Jeff's SGD book exactly (250 / 450 / 900, credit 100, first months 150 / 350 / 800); the B$65 paid floor mirrors the S$65 floor.
// Money stays Recorded-class only — no Stripe prices exist for
// this book and none may be created from it.
const BND_PLANS = [
  {
    id: "self-service",
    name: "Self-Service",
    priceMonthly: 250,
    foundingCredit: 100,
    firstMonthPriceMonthly: 150,
    minMonths: 0,
    visitsPerMonth: 5,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Book from the ranked local roster",
      "5 creator visits a month",
      "Comped visits, or paid at the creator's listed rate",
      "Counted results on every visit",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    priceMonthly: 450,
    foundingCredit: 100,
    firstMonthPriceMonthly: 350,
    minMonths: 0,
    visitsPerMonth: 10,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Self-Service",
      "10 creator visits a month",
      "Built for paid work and reuse",
      "License library with renewal tracking",
      "Priority access to top local creators",
    ],
  },
  {
    id: "managed",
    name: "Scale",
    priceMonthly: 900,
    foundingCredit: 100,
    firstMonthPriceMonthly: 800,
    minMonths: 0,
    visitsPerMonth: 20,
    vatNote: "Plus VAT where it applies.",
    features: [
      "Everything in Growth",
      "20 creator visits a month",
      "We run the campaigns for you",
      "Monthly results review with your team",
    ],
  },
];
const PLAN_BOOK = { USD: PLANS, GBP: GBP_PLANS, NZD: NZD_PLANS, CAD: CAD_PLANS, EUR: EUR_PLANS, DKK: DKK_PLANS, NOK: NOK_PLANS, MXN: MXN_PLANS, AUD: AUD_PLANS, HUF: HUF_PLANS, KRW: KRW_PLANS, JPY: JPY_PLANS, AED: AED_PLANS, ZAR: ZAR_PLANS, BRL: BRL_PLANS, COP: COP_PLANS, SGD: SGD_PLANS, INR: INR_PLANS , THB: THB_PLANS, MYR: MYR_PLANS, IDR: IDR_PLANS, VND: VND_PLANS, ILS: ILS_PLANS, EGP: EGP_PLANS, TRY: TRY_PLANS, QAR: QAR_PLANS, MRU: MRU_PLANS, SAR: SAR_PLANS, JOD: JOD_PLANS, OMR: OMR_PLANS, BHD: BHD_PLANS, LBP: LBP_PLANS, PKR: PKR_PLANS, BDT: BDT_PLANS, LKR: LKR_PLANS, NPR: NPR_PLANS, KHR: KHR_PLANS, MMK: MMK_PLANS, LAK: LAK_PLANS, BND: BND_PLANS };
// London district race (Build -106, Tier 3 item 15b): the five
// Tier 1 districts from the London launch strategy, each mapped
// to its component areas exactly as they exist in the London
// cities list above. An area in no district is outside the race
// field: it counts toward the London market totals and is never
// force-filed into a district. Race rules: first district to 40
// approved founding creators AND 15 founding businesses wins;
// at the 8-week backstop the score is creators x1 + businesses x2.
const LONDON_RACE_DISTRICTS = [
  { id: "shoreditch-spitalfields", name: "Shoreditch/Spitalfields", areas: ["Shoreditch", "Spitalfields"] },
  { id: "borough-bankside", name: "Borough–Bankside", areas: ["Borough", "Bankside", "Bermondsey"] },
  { id: "brixton", name: "Brixton", areas: ["Brixton"] },
  { id: "dalston-hackney", name: "Dalston–Hackney Central–Stoke Newington", areas: ["Dalston", "Hackney Central", "Stoke Newington"] },
  { id: "angel-islington", name: "Angel/Islington", areas: ["Angel", "Islington"] },
];
const LONDON_RACE_TARGETS = { creators: 40, businesses: 15 };
const LONDON_RACE_WEEKS = 8;
const _raceAreaMap = new Map();
for (const d of LONDON_RACE_DISTRICTS) for (const a of d.areas) _raceAreaMap.set(a.toLowerCase(), d.id);
function londonDistrictForArea(area) {
  const key = String(area || "").trim().toLowerCase();
  return key ? (_raceAreaMap.get(key) || null) : null;
}
function planBookFor(currency) {
  return PLAN_BOOK[currency] || PLANS;
}
function planInBook(id, currency) {
  return planBookFor(currency).find((p) => p.id === id) || null;
}

// ---------- typed-city resolution (city -> metro) ----------
// The not-listed signup path takes a free-typed city ("Portsmouth,
// United States") and parks the record in the "Not listed yet"
// pool, even when the town already belongs to a market's published
// city list above (Portsmouth is a Virginia Beach market city).
// The resolver closes that gap: it normalizes the typed value,
// strips state/country suffixes, and matches it against every
// market's city list (and canonical name). Three outcomes:
//   unique    - exactly one market claims the town; the record is
//               filed under that metro and keeps the typed city as
//               its home city.
//   ambiguous - two or more markets claim the town (College Park
//               is in both the Washington DC and Atlanta lists);
//               the record stays unlisted with the candidates
//               stored, and the person picks. A state suffix or
//               hint that exactly one candidate sits in resolves
//               the tie (College Park, GA -> Atlanta).
//   none      - no market claims the town; the typed city stays
//               the demand signal for a future market, unchanged.
// State/country filtering is lenient by design: a filter that
// would empty the candidate pool is ignored rather than punishing
// a mistyped state, so resolution never does worse than the
// unfiltered match. One exception (Build -52): when the pool has
// narrowed to exactly ONE market - the auto-file case - an
// explicit state the market does not sit in, or an explicit
// country different from the market's, VETOES the match and the
// outcome is none. Clarksville is the case: it sits only in
// Nashville's list, so bare "Clarksville" files to Nashville,
// but "Clarksville, VA" is a different real town (Mecklenburg
// County) in no market's footprint, and filing that person into
// Nashville would be the mirror image of the bug -52 fixes. The
// veto never applies to an ambiguous pool: a tie never auto-files,
// and the person's own one-tap pick stays available exactly as
// designed.

// US states and territories a typed suffix or form hint can carry,
// as full name -> USPS code. The reverse lookup is derived.
const US_STATE_CODES = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
  colorado: "CO", connecticut: "CT", delaware: "DE", "district of columbia": "DC",
  florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL",
  indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI",
  minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT",
  nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ",
  "new mexico": "NM", "new york": "NY", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT",
  vermont: "VT", virginia: "VA", washington: "WA", "west virginia": "WV",
  wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};
const US_STATE_BY_CODE = {};
for (const [name, code] of Object.entries(US_STATE_CODES)) US_STATE_BY_CODE[code] = name;

// The state(s) each market sits in, for tie-breaking only. Most
// Magpie markets are single-state; Washington DC spans DC/MD/VA and
// Charlotte reaches into South Carolina (Rock Hill, Fort Mill).
// The Build -52 footprint lists added three more cross-state
// metros: Chicago reaches into Indiana (Gary, Hammond),
// Philadelphia into New Jersey and Delaware (Camden, Cherry Hill,
// Wilmington), and Cincinnati into Kentucky and Indiana
// (Covington, Newport, Lawrenceburg). International markets
// carry none: their country does the work.
const MARKET_STATES = {
  "hampton-roads": ["VA"],
  richmond: ["VA"],
  "washington-dc": ["DC", "MD", "VA"],
  raleigh: ["NC"],
  charlotte: ["NC", "SC"],
  fayetteville: ["NC"],
  wilmington: ["NC"],
  // Build -508: Asheville carries ["NC"] so the NC state
  // hint steers its designed shared-name ties
  // ("Hendersonville", "Fairview", "Canton") to Asheville;
  // Nashville's ["TN"] and Detroit's ["MI"] steer them home.
  asheville: ["NC"],
  baltimore: ["MD"],
  atlanta: ["GA"],
  nashville: ["TN"],
  austin: ["TX"],
  dallas: ["TX"],
  chicago: ["IL", "IN"],
  milwaukee: ["WI"],
  "los-angeles": ["CA"],
  "new-york-city": ["NY", "NJ"],
  boston: ["MA"],
  charlottesville: ["VA"],
  "san-diego": ["CA"],
  "san-francisco": ["CA"],
  sacramento: ["CA"],
  "santa-barbara": ["CA"],
  seattle: ["WA"],
  tampa: ["FL"],
  // Build -430: Sarasota carries ["FL"] so the FL state
  // hint steers the shared-name tie ("Englewood") to
  // Sarasota; Denver's ["CO"] steers it the other way.
  sarasota: ["FL"],
  phoenix: ["AZ"],
  tucson: ["AZ"],
  denver: ["CO"],
  // Build -421: Salt Lake City carries ["UT"] so the UT
  // state hint steers its metro towns (and the typed
  // "Salt Lake City, UT" form) to this market.
  "salt-lake-city": ["UT"],
  minneapolis: ["MN"],
  philadelphia: ["PA", "NJ", "DE"],
  pittsburgh: ["PA"],
  cincinnati: ["OH", "KY", "IN"],
  columbus: ["OH"],
  "new-orleans": ["LA"],
  orlando: ["FL"],
  miami: ["FL"],
  // Build -388: Jacksonville carries ["FL"] so the FL state
  // hint steers the shared-name ties ("Atlantic Beach",
  // "Hilliard") to Jacksonville. Myrtle Beach gains its entry
  // in the same build for the other side of the "Atlantic
  // Beach" tie: its Grand Strand footprint is South Carolina
  // plus the North Carolina Brunswick County towns already in
  // its city list (Calabash, Sunset Beach, Ocean Isle Beach),
  // so it carries ["SC", "NC"] and an SC hint files
  // "Atlantic Beach" to Myrtle Beach.
  jacksonville: ["FL"],
  pensacola: ["FL"],
  "tri-cities": ["TN", "VA"],
  "myrtle-beach": ["SC", "NC"],
  houston: ["TX"],
  "san-antonio": ["TX"],
  "las-vegas": ["NV"],
  detroit: ["MI"],
  "san-juan": ["PR"],
};

const COUNTRY_ALIASES = {
  "united states": "United States",
  "united states of america": "United States",
  usa: "United States",
  us: "United States",
  america: "United States",
  "united kingdom": "United Kingdom",
  uk: "United Kingdom",
  "great britain": "United Kingdom",
  england: "United Kingdom",
  // Build -456 (Jeff, 2026-12-19): "Northern Ireland" typed
  // as a country names the United Kingdom, the same way
  // "England" does above — NI sign-ups belong to the
  // Belfast market (UK/GBP). Build -455 mapped it to
  // "Ireland" for the reversed island fold; corrected here.
  "northern ireland": "United Kingdom",
  canada: "Canada",
  "new zealand": "New Zealand",
  nz: "New Zealand",
  france: "France",
  ireland: "Ireland",
  "republic of ireland": "Ireland",
  eire: "Ireland",
  netherlands: "Netherlands",
  holland: "Netherlands",
  "the netherlands": "Netherlands",
  denmark: "Denmark",
  danmark: "Denmark",
  mexico: "Mexico",
  "méxico": "Mexico",
  spain: "Spain",
  portugal: "Portugal",
  // Build -471: Italy and Greece join the country set, so
  // a typed "Rome, Italy" / "Athens, GR" parses its country
  // hint (and a contradicting country vetoes the filing,
  // the standing resolver shape).
  italy: "Italy",
  italia: "Italy",
  it: "Italy",
  greece: "Greece",
  hellas: "Greece",
  ellada: "Greece",
  gr: "Greece",
  "united arab emirates": "United Arab Emirates",
  uae: "United Arab Emirates",
  "puerto rico": "Puerto Rico",
  // Build -268: the three new market countries, so a typed
  // "Budapest, Hungary" / "Seoul, South Korea" / "Tokyo,
  // Japan" parses its country hint (and a contradicting
  // country vetoes the filing, the standing resolver shape).
  hungary: "Hungary",
  "south korea": "South Korea",
  korea: "South Korea",
  "republic of korea": "South Korea",
  japan: "Japan",
  // Build -318: the five new South Africa founding markets,
  // so a typed "Cape Town, South Africa" / "Durban, ZA"
  // parses its country hint (and a contradicting country
  // vetoes the filing, the standing resolver shape).
  "south africa": "South Africa",
  "republic of south africa": "South Africa",
  za: "South Africa",
  // Build -346: the two new market countries, so a typed
  // "São Paulo, Brazil" / "Bogotá, Colombia" parses its
  // country hint (and a contradicting country vetoes the
  // filing, the standing resolver shape). "Brasil" is the
  // local-language name, the Build -268 Hungary pattern.
  brazil: "Brazil",
  brasil: "Brazil",
  colombia: "Colombia",
  // Build -418: Australia was the one roster country with
  // no entry here — Sydney and Melbourne carry the
  // namesakes Liverpool, Brighton and Doncaster, which
  // this build's England markets now share — so a typed
  // "Liverpool, Australia" / "Brighton, AU" parses its
  // country hint and files Sydney or Melbourne instead of
  // tying with the new England markets (and a
  // contradicting country vetoes the filing, the
  // standing resolver shape).
  australia: "Australia",
  au: "Australia",
  // Build -425: the Philippines joins the roster with
  // Manila, so a typed "Pasig, Philippines" / "Makati,
  // PH" parses its country hint (and a contradicting
  // country vetoes the filing, the standing resolver
  // shape). The hint is also what breaks the designed
  // "San Juan" tie toward Manila.
  philippines: "Philippines",
  ph: "Philippines",
  // Build -460: India joins the roster with the eight
  // India founding markets, so a typed "Noida, India" /
  // "Thane, IN" parses its country hint (and a
  // contradicting country vetoes the filing, the
  // standing resolver shape). "Bharat" is the
  // local-language name, the Build -346 pattern.
  india: "India",
  in: "India",
  bharat: "India",
  // Build -468: the 22 new market countries, so a typed
  // "Bangkok, Thailand" / "Karachi, PK" parses its country
  // hint (and a contradicting country vetoes the filing,
  // the standing resolver shape).
  thailand: "Thailand",
  th: "Thailand",
  malaysia: "Malaysia",
  my: "Malaysia",
  indonesia: "Indonesia",
  id: "Indonesia",
  vietnam: "Vietnam",
  "viet nam": "Vietnam",
  vn: "Vietnam",
  israel: "Israel",
  il: "Israel",
  egypt: "Egypt",
  eg: "Egypt",
  turkey: "Turkey",
  "t\u00fcrkiye": "Turkey",
  turkiye: "Turkey",
  tr: "Turkey",
  qatar: "Qatar",
  qa: "Qatar",
  "saudi arabia": "Saudi Arabia",
  sa: "Saudi Arabia",
  ksa: "Saudi Arabia",
  jordan: "Jordan",
  jo: "Jordan",
  kuwait: "Kuwait",
  kw: "Kuwait",
  lebanon: "Lebanon",
  lb: "Lebanon",
  oman: "Oman",
  om: "Oman",
  bahrain: "Bahrain",
  bh: "Bahrain",
  pakistan: "Pakistan",
  pk: "Pakistan",
  bangladesh: "Bangladesh",
  bd: "Bangladesh",
  "sri lanka": "Sri Lanka",
  lk: "Sri Lanka",
  nepal: "Nepal",
  np: "Nepal",
  cambodia: "Cambodia",
  kh: "Cambodia",
  myanmar: "Myanmar",
  burma: "Myanmar",
  mm: "Myanmar",
  laos: "Laos",
  "lao pdr": "Laos",
  la: "Laos",
  brunei: "Brunei",
  bn: "Brunei",
  // Build -497: Malta joins the roster, so a typed
  // "Valletta, Malta" / "Sliema, MT" parses its country
  // hint (and a contradicting country vetoes the filing,
  // the standing resolver shape).
  malta: "Malta",
  mt: "Malta",
  // Build -498: Mauritania joins the roster, so a typed
  // "Nouakchott, Mauritania" / "Nouakchott, MR" parses
  // its country hint.
  mauritania: "Mauritania",
  mr: "Mauritania",
  // Build -499: Croatia and Slovenia join the roster,
  // so typed "Zagreb, Croatia" / "Zagreb, HR" and
  // "Ljubljana, Slovenia" / "Ljubljana, SI" parse
  // their country hints.
  croatia: "Croatia",
  hr: "Croatia",
  slovenia: "Slovenia",
  si: "Slovenia",
};

function normalizeCityKey(s) {
  return String(s || "").toLowerCase().replace(/[.'’]/g, "").replace(/\s+/g, " ").trim();
}

function stateCodeOf(part) {
  if (!part) return null;
  const raw = String(part).trim();
  if (/^[A-Za-z]{2}$/.test(raw) && US_STATE_BY_CODE[raw.toUpperCase()]) return raw.toUpperCase();
  return US_STATE_CODES[normalizeCityKey(raw)] || null;
}

function countryNameOf(part) {
  if (!part) return null;
  return COUNTRY_ALIASES[normalizeCityKey(part)] || null;
}

// Splits a typed city value into its parts: the city itself plus
// any state and country the value or the form hints carry.
// "Portsmouth, United States" -> { city: "Portsmouth", country:
// "United States" }; "College Park, GA" -> { city: "College Park",
// state: "GA" }. The returned keys are every spelling worth trying
// against the city lists: the city as typed, the legacy-alias
// normalization of it (so a typed "Hampton Roads" still lands on
// Virginia Beach), and city + state code ("Washington" + "DC" ->
// "Washington DC", a listed city).
function parseTypedCity(raw, hints) {
  const h = hints || {};
  const parts = String(raw || "").split(",").map((p) => p.trim()).filter(Boolean);
  const city = parts.length ? parts[0] : "";
  let state = null;
  let country = null;
  for (const part of parts.slice(1)) {
    const c = countryNameOf(part);
    if (c) { country = country || c; continue; }
    const s = stateCodeOf(part);
    if (s) {
      state = state || s;
      if (s === "PR") country = country || "Puerto Rico";
    }
    // Anything else (a province, a county) is ignored: it cannot
    // disambiguate between Magpie markets today.
  }
  if (!state) state = stateCodeOf(h.state);
  if (!country) country = countryNameOf(h.country);
  const keys = [];
  const push = (k) => { if (k && !keys.includes(k)) keys.push(k); };
  push(normalizeCityKey(city));
  push(normalizeCityKey(normalizeMarketName(city)));
  if (state) push(`${normalizeCityKey(city)} ${state.toLowerCase()}`);
  return { city, state, country, keys };
}

function matchCityInMarkets(cityKey, markets) {
  const hits = [];
  for (const m of markets) {
    const names = [m.name, ...(m.cities || [])];
    for (const n of names) {
      if (normalizeCityKey(normalizeMarketName(n)) === cityKey) {
        hits.push({ market: m, matchedCity: n });
        break;
      }
    }
  }
  return hits;
}

// resolveTypedCity(raw, hints, markets?) -> one of
//   { status: "unique", market, marketId, city, state, country }
//   { status: "ambiguous", markets: [names], matches: [{ market,
//     city }], city, state, country }
//   { status: "none", city }
// `city` on a unique result is the matched list spelling (what the
// confirmation copy names); on an ambiguous result it is the
// typed city as given.
function resolveTypedCity(raw, hints, markets) {
  const list = Array.isArray(markets) && markets.length ? markets : MARKETS;
  const parsed = parseTypedCity(raw, hints);
  if (!parsed.city) return { status: "none", city: "" };
  const byId = new Map();
  for (const key of parsed.keys) {
    for (const hit of matchCityInMarkets(key, list)) {
      if (!byId.has(hit.market.id)) byId.set(hit.market.id, hit);
    }
  }
  let pool = [...byId.values()];
  if (!pool.length) return { status: "none", city: parsed.city };
  if (parsed.country) {
    const byCountry = pool.filter((hit) => (hit.market.country || "United States") === parsed.country);
    if (byCountry.length) pool = byCountry;
  }
  if (parsed.state) {
    const byState = pool.filter((hit) => (MARKET_STATES[hit.market.id] || []).includes(parsed.state));
    if (byState.length) pool = byState;
  }
  if (pool.length === 1) {
    const hit = pool[0];
    // Build -52 veto (see the design note above): an explicit
    // state or country that contradicts the one surviving market
    // means the typed town is a same-named place elsewhere; the
    // record stays unlisted with its typed city as the demand
    // signal instead of being auto-filed into the wrong metro.
    if (parsed.country && (hit.market.country || "United States") !== parsed.country) {
      return { status: "none", city: parsed.city };
    }
    const homeStates = MARKET_STATES[hit.market.id] || [];
    if (parsed.state && homeStates.length && !homeStates.includes(parsed.state)) {
      return { status: "none", city: parsed.city };
    }
    return { status: "unique", market: hit.market.name, marketId: hit.market.id, city: hit.matchedCity, state: parsed.state, country: parsed.country };
  }
  return {
    status: "ambiguous",
    markets: pool.map((hit) => hit.market.name),
    matches: pool.map((hit) => ({ market: hit.market.name, city: hit.matchedCity })),
    city: parsed.city,
    state: parsed.state,
    country: parsed.country,
  };
}


// Creator map coordinates (Build -364, Jeff, 2026-12-13): the Admin Stats
// Map view plots every founding market, so each MARKETS name
// carries its city-centre point here, keyed by the canonical
// market name (the same key normalizeMarketName returns).
// Values are the verified standalone creator map's table plus
// the coordinator's looked-up points for the markets that map
// had no creators in yet. A verify check asserts every MARKETS
// name has a finite in-range pair, so a new market cannot ship
// without its point.
const MARKET_COORDS = {
  "Virginia Beach": [36.85, -75.98],
  "Richmond": [37.54, -77.44],
  "Washington DC": [38.91, -77.04],
  "Raleigh": [35.78, -78.64],
  "Charlotte": [35.23, -80.84],
  "Fayetteville": [35.05, -78.88],
  "Wilmington": [34.21, -77.87],
  "Baltimore": [39.29, -76.61],
  "Atlanta": [33.75, -84.39],
  "Nashville": [36.16, -86.78],
  "Austin": [30.27, -97.74],
  "Dallas-Fort Worth": [32.78, -96.8],
  "Chicago": [41.88, -87.63],
  "Milwaukee": [43.04, -87.91],
  "Los Angeles": [34.05, -118.24],
  "New York City": [40.71, -74.01],
  "Boston": [42.36, -71.06],
  "Charlottesville": [38.03, -78.49],
  "San Diego": [32.72, -117.16],
  "San Francisco": [37.77, -122.42],
  "Sacramento": [38.58, -121.49],
  "Santa Barbara": [34.42, -119.70],
  // Build -508: coords for the two new markets.
  "Asheville": [35.59, -82.32],
  "Oslo": [59.91, 10.75],
  "Seattle": [47.61, -122.33],
  "Tampa": [27.95, -82.46],
  // Build -430: Sarasota's point (the Build -364
  // invariant: every market carries one).
  "Sarasota": [27.3364, -82.5307],
  "Phoenix": [33.45, -112.07],
  "Tucson": [32.22, -110.97],
  "Denver": [39.74, -104.99],
  "Salt Lake City": [40.76, -111.89],
  "Minneapolis": [44.98, -93.27],
  "Philadelphia": [39.95, -75.17],
  "Pittsburgh": [40.44, -79.99],
  "Cincinnati": [39.1, -84.51],
  "Columbus": [39.96, -83],
  "New Orleans": [29.95, -90.07],
  "Orlando": [28.54, -81.38],
  "Miami": [25.76, -80.19],
  "Jacksonville": [30.33, -81.66],
  "Pensacola": [30.42, -87.22],
  "Tri-Cities": [36.52, -82.35],
  "Houston": [29.76, -95.37],
  "San Antonio": [29.42, -98.49],
  "Las Vegas": [36.17, -115.14],
  "Detroit": [42.33, -83.05],
  "San Juan": [18.47, -66.11],
  "London": [51.51, -0.13],
  "Manchester": [53.48, -2.24],
  "Edinburgh": [55.95, -3.19],
  "Belfast": [54.6, -5.93],
  // Build -491: keyed by the canonical name, so the point
  // follows the rename — "West Midlands" keeps Birmingham's
  // city-centre point (52.48, -1.9), the market's anchor city.
  "West Midlands": [52.48, -1.9],
  // Build -421 backfill: the eight Build -418 England
  // markets shipped without their points; the Build -364
  // invariant is that every market carries one.
  "Leeds": [53.8, -1.55],
  "Liverpool": [53.41, -2.98],
  "Bristol": [51.45, -2.59],
  "Sheffield": [53.38, -1.47],
  "Newcastle": [54.98, -1.61],
  "Brighton": [50.82, -0.14],
  "Nottingham": [52.95, -1.15],
  "Oxford": [51.75, -1.26],
  "Dublin": [53.35, -6.26],
  "Amsterdam": [52.37, 4.9],
  "Copenhagen": [55.68, 12.57],
  "Mexico City": [19.43, -99.13],
  "Dubai": [25.2, 55.27],
  "Singapore": [1.35, 103.82],
  // Build -497: Malta's point (the Build -364
  // invariant: every market carries one).
  "Malta": [35.9, 14.41],
  // Build -498: Mauritania's point, at Nouakchott (the
  // Build -364 invariant: every market carries one).
  "Mauritania": [18.09, -15.95],
  // Build -499: Croatia's and Slovenia's points, at
  // Zagreb and Ljubljana (the Build -364 invariant:
  // every market carries one).
  "Croatia": [45.81, 15.98],
  "Slovenia": [46.05, 14.51],
  // Build -425: Manila's point (the Build -364
  // invariant: every market carries one).
  "Manila": [14.5995, 120.9842],
  // Build -460: the eight India markets' points (the
  // Build -364 invariant: every market carries one).
  "Delhi": [28.61, 77.21],
  "Mumbai": [19.08, 72.88],
  "Bengaluru": [12.97, 77.59],
  "Hyderabad": [17.39, 78.49],
  "Chennai": [13.08, 80.27],
  "Kolkata": [22.57, 88.36],
  "Pune": [18.52, 73.86],
  "Ahmedabad": [23.02, 72.57],
  // Build -465: coords for the ten India metros.
  "Jaipur": [26.91, 75.79],
  "Lucknow": [26.85, 80.95],
  "Surat": [21.17, 72.83],
  "Indore": [22.72, 75.86],
  "Kochi": [9.93, 76.27],
  "Chandigarh": [30.73, 76.78],
  "Nagpur": [21.15, 79.09],
  "Coimbatore": [11.02, 76.96],
  "Bhubaneswar": [20.3, 85.82],
  "Guwahati": [26.14, 91.74],
  "Paris": [48.86, 2.35],
  "Barcelona": [41.39, 2.17],
  "Lisbon": [38.72, -9.14],
  "Budapest": [47.5, 19.04],
  "Seoul": [37.57, 126.98],
  "Tokyo": [35.68, 139.69],
  "Edmonton": [53.55, -113.49],
  "Winnipeg": [49.9, -97.14],
  "Côte d'Azur": [43.7, 7.27],
  "Myrtle Beach": [33.69, -78.88],
  "Cape Town": [-33.92, 18.42],
  "Johannesburg": [-26.2, 28.05],
  "Durban": [-29.85, 31.02],
  "Pretoria": [-25.75, 28.19],
  "Stellenbosch": [-33.93, 18.86],
  "Honolulu": [21.31, -157.86],
  "São Paulo": [-23.55, -46.63],
  "Bogotá": [4.71, -74.07],
  "Medellín": [6.24, -75.58],
  "Gqeberha": [-33.96, 25.6],
  "Sydney": [-33.87, 151.21],
  "Melbourne": [-37.81, 144.96],
  "Perth": [-31.95, 115.86],
  "Vancouver": [49.28, -123.12],
  "Calgary": [51.05, -114.07],
  "Toronto": [43.65, -79.38],
  "Montreal": [45.5, -73.57],
  // Build -465: coords for the four Canadian markets.
  "Ottawa": [45.42, -75.7],
  "Halifax": [44.65, -63.57],
  "Saskatoon": [52.13, -106.67],
  "Victoria": [48.43, -123.37],
  "Auckland": [-36.85, 174.76],
  "Wellington": [-41.29, 174.78],
  "Christchurch": [-43.53, 172.64],
  // Build -468: coords for the 26 Christmas-map markets.
  "Bangkok": [13.7563, 100.5018],
  "Kuala Lumpur": [3.139, 101.6869],
  "Jakarta": [-6.2088, 106.8456],
  "Bali": [-8.6705, 115.2126],
  "Ho Chi Minh City": [10.8231, 106.6297],
  "Hanoi": [21.0278, 105.8342],
  "Phnom Penh": [11.5449, 104.8922],
  "Yangon": [16.8409, 96.1735],
  "Vientiane": [17.9757, 102.6331],
  "Bandar Seri Begawan": [4.9031, 114.9398],
  "Tel Aviv": [32.0853, 34.7818],
  "Cairo": [30.0444, 31.2357],
  "Istanbul": [41.0082, 28.9784],
  "Doha": [25.2854, 51.531],
  "Riyadh": [24.7136, 46.6753],
  "Jeddah": [21.4858, 39.1925],
  "Amman": [31.9454, 35.9284],
  "Kuwait City": [29.3759, 47.9774],
  "Beirut": [33.8938, 35.5016],
  "Muscat": [23.588, 58.3829],
  "Manama": [26.2285, 50.586],
  "Karachi": [24.8607, 67.0011],
  "Lahore": [31.5204, 74.3587],
  "Dhaka": [23.8103, 90.4125],
  "Colombo": [6.9271, 79.8612],
  "Kathmandu": [27.7103, 85.3222],
  // Build -471: coords for the nine Italy + Greece markets.
  "Rome": [41.9028, 12.4964],
  "Milan": [45.4642, 9.19],
  "Florence": [43.7696, 11.2558],
  "Naples": [40.8518, 14.2681],
  "Bologna": [44.4949, 11.3426],
  "Turin": [45.0703, 7.6869],
  "Venice": [45.4408, 12.3155],
  "Athens": [37.9838, 23.7275],
  "Thessaloniki": [40.6401, 22.9444],
};

module.exports = { MARKETS, MARKET_COORDS, MARKET_NAME_ALIASES, normalizeMarketName, currencyForMarket, paidFloorForMarket, DEFAULT_CURRENCY, MARKET_STATES, parseTypedCity, resolveTypedCity, TIERS, CREATOR_CATEGORIES, CREATOR_LANGUAGES, COMP_CATEGORIES, BUSINESS_CATEGORIES, TOPIC_CATEGORIES, TOPIC_FOLD, TOPIC_NEARBY, foldTopic, PLANS, GBP_PLANS, NZD_PLANS, CAD_PLANS, AUD_PLANS, BRL_PLANS, COP_PLANS, SGD_PLANS, INR_PLANS, THB_PLANS, MYR_PLANS, IDR_PLANS, VND_PLANS, ILS_PLANS, EGP_PLANS, TRY_PLANS, QAR_PLANS, MRU_PLANS, SAR_PLANS, JOD_PLANS, OMR_PLANS, BHD_PLANS, LBP_PLANS, PKR_PLANS, BDT_PLANS, LKR_PLANS, NPR_PLANS, KHR_PLANS, MMK_PLANS, LAK_PLANS, BND_PLANS, PLAN_BOOK, planBookFor, planInBook, LONDON_RACE_DISTRICTS, LONDON_RACE_TARGETS, LONDON_RACE_WEEKS, londonDistrictForArea, PROFESSIONS, LEGACY_PROFESSIONS, REALTOR_PROFESSION, canonicalFromList, tierForFollowers, normalizeTierBand, MIN_TOTAL_AUDIENCE };
