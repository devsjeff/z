import { hashString, templatePageSlug } from "./design";
import type { ArtIcon, DemoContent, HeroVariant, SectionConfig, SectionKind, SectionVariant, SiteTemplate, TemplateCategory } from "./types";

/**
 * Turns a catalog definition into a full multi-page sample website: more pages,
 * long modern pages and extra fictional content. Pure data work, safe on the
 * public demo route. Authored titles, subtitles and variants are always kept.
 */

type Tier = "basic" | "standard" | "premium";

/** Pages per tier, matching what the website packages include. Designs are never cut below their authored pages. */
export const PAGE_TARGET: Record<Tier, number> = { basic: 5, standard: 8, premium: 10 };

type Pairs = [string, string][];
interface CategoryContent {
  stats: Pairs;
  process: Pairs;
  /** [tag, title, excerpt] */
  journal: [string, string, string][];
  faqs: Pairs;
  quote: string;
  ticker: string[];
  gallery: [ArtIcon, string][];
  teamPage: string;
}

const c = (stats: Pairs, process: Pairs, journal: CategoryContent["journal"], faqs: Pairs, quote: string, ticker: string[], gallery: CategoryContent["gallery"], teamPage = "Our Team"): CategoryContent => ({
  stats, process, journal, faqs, quote, ticker, gallery, teamPage,
});

const CONTENT: Record<TemplateCategory, CategoryContent> = {
  gym_fitness: c(
    [["40+", "classes every week"], ["6 AM", "first batch starts"], ["3", "training zones"], ["1", "free trial session"]],
    [["Visit and try", "Walk in for a trial session and see the floor, the coaches and the timings."], ["Set your goal", "A coach notes your goal, history and the days you can train."], ["Get your plan", "You get a simple weekly plan that matches your level."], ["Track progress", "We review every month and adjust the plan with you."]],
    [["Training", "Your first month in the gym", "What to expect in week one, how often to train and why rest days matter."], ["Food", "Simple meals around a workout", "Everyday Indian food choices before and after training."], ["Habit", "Staying regular after the new-year rush", "Small changes that make showing up easier."]],
    [["Is there a trial session?", "Yes, you can try one session before joining."], ["Do you help beginners?", "Every new member gets a short orientation with a coach."], ["Can I pause my membership?", "Pause rules are explained on the plan you choose."]],
    "A good gym is one you keep coming back to. We plan for your tenth week, not only your first day.",
    ["Strength", "Cardio", "Mobility", "HIIT", "Yoga", "Coaching"],
    [["dumbbell", "Weights floor"], ["timer", "HIIT zone"], ["bike", "Cardio row"], ["flame", "Evening batch"], ["users", "Group class"], ["trophy", "Member wall"], ["heart-pulse", "Warm-up area"], ["music", "Studio"]],
    "Trainers",
  ),
  restaurant: c(
    [["60+", "dishes on the menu"], ["7", "days open"], ["2", "seating areas"], ["20 min", "usual takeaway time"]],
    [["Pick your dishes", "Browse the menu with prices and veg or non-veg marks."], ["Book or order", "Reserve a table or send your takeaway order on WhatsApp."], ["We cook fresh", "Your food is prepared after the order, not before."], ["Enjoy", "Dine with us or collect a packed, labelled order."]],
    [["Kitchen", "How our gravies are made", "Slow cooking, fresh spices and no shortcuts on the base."], ["Season", "What is on the seasonal menu", "Dishes that change with the market."], ["Table", "Planning a small family function", "Seating, set menus and what to order for twenty."]],
    [["Do you take table bookings?", "Yes, send the date, time and number of people."], ["Is there a pure-veg section?", "Each dish is marked veg or non-veg on the menu."], ["Do you handle party orders?", "Yes, share the headcount a few days ahead."]],
    "We would rather serve fewer dishes well than a long list made in a hurry.",
    ["Fresh", "Family tables", "Takeaway", "Tandoor", "Chai", "Desserts"],
    [["utensils", "Dining room"], ["chef-hat", "Kitchen"], ["soup", "House special"], ["coffee", "Coffee corner"], ["cake", "Desserts"], ["salad", "Fresh plates"], ["pizza", "Oven"], ["users", "Family table"]],
    "Our Chefs",
  ),
  hospital_clinic: c(
    [["6", "days open"], ["3", "consulting rooms"], ["2", "daily session timings"], ["1", "simple booking step"]],
    [["Request a slot", "Send your name, preferred day and time."], ["Get confirmation", "The front desk confirms your appointment."], ["Visit the clinic", "Bring earlier reports and a list of medicines."], ["Follow up", "You are told when and why to come back."]],
    [["Visit", "Preparing for your first appointment", "What to carry and how to note your symptoms."], ["Records", "Keeping your reports together", "A simple way to organise papers for every visit."], ["Clinic", "Using the appointment desk", "Booking, rescheduling and what to do if you are late."]],
    [["How do I book?", "Use the form or message the front desk."], ["Can I reschedule?", "Yes, tell the desk as early as you can."], ["Is this for emergencies?", "No. For an emergency, go to the nearest hospital."]],
    "Clear timings, a calm waiting area and time to ask questions.",
    ["Appointments", "Reports", "Follow-up", "Accessible", "Clean", "On time"],
    [["stethoscope", "Consulting room"], ["heart-pulse", "Check-up desk"], ["pill", "Pharmacy counter"], ["microscope", "Sample collection"], ["users", "Waiting area"], ["clock", "Appointment desk"], ["shield", "Hygiene station"], ["map-pin", "Entrance"]],
    "Doctors",
  ),
  catering: c(
    [["1500", "guests at large events"], ["5", "menu styles"], ["1", "tasting before large events"], ["7", "days of service"]],
    [["Share the occasion", "Date, venue, headcount and food preferences."], ["Choose the menu", "We suggest a menu and a per-plate price."], ["Taste first", "For larger events you can taste before confirming."], ["Serve on the day", "Our team cooks, sets up, serves and clears."]],
    [["Planning", "How many dishes do you really need", "A practical guide by guest count."], ["Menu", "Live counters that guests love", "Chaat, dosa and dessert counters explained."], ["Checklist", "Seven things to confirm a week before", "Water, power, seating and timing."]],
    [["How early should I book?", "Two to four weeks ahead for most functions."], ["Can the menu be customised?", "Yes, dishes can be swapped within the plan."], ["Is staff included?", "Serving staff is listed in your quote."]],
    "Guests remember whether the food was hot and whether anyone had to wait.",
    ["Weddings", "Birthdays", "Corporate", "Pooja", "Live counters", "Buffet"],
    [["utensils", "Buffet setup"], ["chef-hat", "Live counter"], ["soup", "Main course"], ["cake", "Dessert table"], ["users", "Service team"], ["party", "Celebration"], ["salad", "Starters"], ["truck", "Delivery"]],
    "Our Chefs",
  ),
  salon_spa: c(
    [["30+", "services listed"], ["7", "days open"], ["1", "patch test before colour"], ["45 min", "typical appointment"]],
    [["Choose a service", "Prices and durations are listed up front."], ["Book a time", "Pick a slot that suits you on WhatsApp."], ["Consult", "Your stylist confirms what you want before starting."], ["Care after", "You leave with simple aftercare tips."]],
    [["Hair", "Looking after coloured hair", "Washing, heat and how often to trim."], ["Skin", "Getting ready before a function", "When to book facials and why not the day before."], ["Bridal", "A calm bridal timeline", "Trials, skin prep and the final week."]],
    [["Do I need an appointment?", "Booking is recommended, walk-ins depend on the day."], ["Do you do bridal packages?", "Yes, with a trial before the date."], ["Which products are used?", "Ask your stylist; the brands are shown in the salon."]],
    "A good appointment starts with listening, not with scissors.",
    ["Hair", "Skin", "Nails", "Bridal", "Spa", "Grooming"],
    [["scissors", "Styling chair"], ["sparkles", "Finishing"], ["flower", "Spa room"], ["droplets", "Wash station"], ["brush", "Makeup desk"], ["gem", "Bridal look"], ["leaf", "Relaxation"], ["users", "Reception"]],
    "Stylists",
  ),
  coaching_education: c(
    [["6", "days of classes"], ["25", "students per batch"], ["1", "free demo class"], ["4", "tests every month"]],
    [["Attend a demo", "Sit in one class before deciding."], ["Join a batch", "Pick the timing that fits school or work."], ["Practise weekly", "Worksheets and tests after each topic."], ["Review progress", "Parents and students get a clear report."]],
    [["Study", "Making a weekly revision plan", "A simple timetable that students can keep."], ["Exams", "The month before the exam", "What to revise and what to leave."], ["Parents", "Helping without pressure", "Questions that open a useful conversation."]],
    [["Is there a demo class?", "Yes, one demo class can be booked."], ["How big are batches?", "Batch size is listed with each course."], ["What if a class is missed?", "Ask for the notes and doubt session."]],
    "Small batches mean a teacher notices who has stopped asking questions.",
    ["Demo class", "Small batches", "Tests", "Doubt hour", "Notes", "Reports"],
    [["book", "Classroom"], ["graduation", "Results board"], ["calculator", "Practice hour"], ["laptop", "Computer lab"], ["pen", "Test day"], ["lightbulb", "Doubt session"], ["users", "Study group"], ["calendar", "Timetable"]],
    "Faculty",
  ),
  hotel_travel: c(
    [["24 h", "front desk"], ["4", "room or package types"], ["12 noon", "usual check-in"], ["1", "message to book"]],
    [["Check the options", "Rooms or packages with prices and what is included."], ["Send your dates", "Tell us the dates and number of guests."], ["Confirm", "You receive the price and terms in writing."], ["Arrive", "We help with directions and local tips."]],
    [["Guide", "Two days around town", "A relaxed plan for first-time visitors."], ["Travel", "What to pack by season", "Light layers, walking shoes and more."], ["Stay", "Booking direct, step by step", "What is included and how to change dates."]],
    [["How do I book?", "Send your dates through the form or WhatsApp."], ["Is breakfast included?", "It is listed with each room or package."], ["Can dates be changed?", "Change and cancellation terms are shared before you pay."]],
    "The best review of a stay is a good night's sleep.",
    ["Stay", "Explore", "Local food", "Airport help", "Family rooms", "Day trips"],
    [["bed", "Room"], ["sun", "Morning view"], ["palm", "Garden"], ["utensils", "Breakfast"], ["map", "Local tour"], ["luggage", "Reception"], ["mountain", "Day trip"], ["camera", "Surroundings"]],
  ),
  retail_shop: c(
    [["500+", "items in stock"], ["7", "days open"], ["2", "ways to order"], ["1", "friendly counter"]],
    [["Browse", "See the main ranges and offers."], ["Ask for availability", "Send a photo or list on WhatsApp."], ["Pick up or delivery", "Collect from the shop or ask about local delivery."], ["After sale", "Keep the bill for exchange under shop terms."]],
    [["New in", "What arrived this week", "Fresh stock and restocked favourites."], ["Guide", "Choosing the right one", "Questions to ask before you buy."], ["Offers", "Making the most of season sales", "Plan purchases around festival weeks."]],
    [["Do you deliver locally?", "Ask on WhatsApp with your area."], ["Can items be exchanged?", "Exchange terms are printed on the bill."], ["Do you take bulk orders?", "Yes, share the quantity and date."]],
    "A neighbourhood shop should know what you came for last time.",
    ["New stock", "Offers", "Bulk orders", "Local delivery", "Gift packing", "UPI accepted"],
    [["store", "Shop front"], ["shopping-bag", "New arrivals"], ["tag", "Offers"], ["package", "Packing"], ["gift", "Gift corner"], ["truck", "Delivery"], ["shirt", "Display"], ["users", "Counter"]],
  ),
  home_services: c(
    [["6", "days a week"], ["1", "clear quote before work"], ["3", "steps to book"], ["30 days", "follow-up support"]],
    [["Tell us the need", "Describe the job and share a photo if you can."], ["Get a quote", "Price and timing are confirmed before we start."], ["We do the work", "A named person arrives with what is needed."], ["Check and pay", "Look over the work before paying."]],
    [["Care", "Small checks that prevent big repairs", "A monthly list for homes and shops."], ["Booking", "What to tell us on the first call", "Details that save a second visit."], ["Season", "Getting ready before the rains", "Drains, wiring and seals."]],
    [["Is the visit charged?", "Any visit charge is told before booking."], ["Do you give a written quote?", "Yes, for jobs above a basic repair."], ["Which areas do you cover?", "Share your locality and we confirm."]],
    "Say what it will cost, then arrive when you said you would.",
    ["On time", "Clear quote", "Neat work", "Local team", "Follow-up", "Easy booking"],
    [["wrench", "Repair work"], ["hammer", "Tools"], ["zap", "Electrical"], ["spray", "Deep cleaning"], ["home", "Home visit"], ["truck", "Service van"], ["shield", "Safety gear"], ["check", "Final check"]],
  ),
  real_estate: c(
    [["4", "localities covered"], ["1", "site visit plan"], ["3", "property types"], ["7", "days for enquiries"]],
    [["Share your need", "Budget, locality and size."], ["Shortlist", "We send matching options with details."], ["Site visit", "See the property at a time that suits you."], ["Paperwork", "Documents are listed for your own verification."]],
    [["Buying", "Documents to ask for", "A checklist to take to your legal adviser."], ["Locality", "How to judge a neighbourhood", "Water, roads, schools and commute."], ["Renting", "Before you sign", "Deposit, notice and repairs."]],
    [["Is a site visit free?", "Any charge is told before the visit."], ["Are prices final?", "Listed prices are samples and subject to confirmation."], ["Do you help with loans?", "We can point you to lenders; approval is theirs."]],
    "A good property decision is slow, documented and visited twice.",
    ["Plots", "Flats", "Commercial", "Rentals", "Site visits", "Documents"],
    [["building", "Project view"], ["home", "Sample home"], ["key", "Handover"], ["ruler", "Floor plan"], ["landmark", "Locality"], ["map-pin", "Location"], ["sofa", "Living room"], ["sun", "Balcony"]],
  ),
  photography: c(
    [["3", "coverage styles"], ["2", "previews in a week"], ["1", "online gallery"], ["7", "days for enquiries"]],
    [["Share the date", "Occasion, venue and hours needed."], ["Plan the shots", "A short call on people and moments that matter."], ["Shoot day", "We arrive early and stay out of the way."], ["Delivery", "Selected, edited photos in an online gallery."]],
    [["Planning", "Making a family photo list", "So nobody is missed on the day."], ["Light", "Why golden hour matters", "Timing an outdoor shoot."], ["Albums", "Choosing photos for print", "How to pick fewer, better frames."]],
    [["How many photos do we get?", "It depends on the package and hours."], ["When are they delivered?", "Timelines are written into the quote."], ["Do you travel?", "Yes, travel cost is added up front."]],
    "Good photographs happen when people forget the camera is there.",
    ["Weddings", "Portraits", "Products", "Events", "Albums", "Reels"],
    [["camera", "Studio"], ["aperture", "Portrait"], ["image", "Album"], ["film", "Highlight reel"], ["sun", "Outdoor"], ["users", "Family"], ["sparkles", "Details"], ["party", "Celebration"]],
    "Photographers",
  ),
  automobile: c(
    [["6", "days a week"], ["1", "estimate before work"], ["2", "service bays"], ["30 days", "follow-up support"]],
    [["Book a slot", "Tell us the vehicle and the problem."], ["Inspection", "We check and explain what is needed."], ["Approve", "Work starts only after you agree the estimate."], ["Delivery", "Old parts and the bill are shown to you."]],
    [["Care", "Monsoon checks for your vehicle", "Brakes, tyres, wipers and battery."], ["Mileage", "Habits that save fuel", "Tyre pressure, gear use and idling."], ["Service", "What a periodic service covers", "So the bill makes sense."]],
    [["Is pickup available?", "Ask with your location."], ["Do you use genuine parts?", "Part options and prices are told before fitting."], ["How long does service take?", "You get an expected time at check-in."]],
    "Explain the fault, show the part, then fix it.",
    ["Service", "Repair", "Wash", "Tyres", "Battery", "Pickup"],
    [["car", "Service bay"], ["cog", "Engine work"], ["gauge", "Diagnostics"], ["fuel", "Fluids"], ["wrench", "Tool wall"], ["bike", "Two-wheeler"], ["droplets", "Wash"], ["shield", "Safety check"]],
    "Mechanics",
  ),
  interior_design: c(
    [["4", "design stages"], ["3D", "views before work"], ["1", "written estimate"], ["2", "site visits to start"]],
    [["Meet and measure", "We see the space and listen to how you use it."], ["Design", "Layouts, materials and 3D views."], ["Estimate", "A written, itemised cost and timeline."], ["Build and hand over", "Regular updates until the final walk-through."]],
    [["Kitchen", "Planning storage that works", "Where daily things should live."], ["Light", "Three layers of lighting", "General, task and accent."], ["Budget", "Where to spend and where to save", "Materials that last."]],
    [["Do you work on small rooms?", "Yes, single rooms are welcome."], ["Can I use my own vendor?", "Discuss this at the estimate stage."], ["How long does a home take?", "It depends on size; a timeline is given in writing."]],
    "A room is finished when the people in it stop noticing the design and start living.",
    ["Living", "Kitchen", "Bedroom", "Office", "Lighting", "Storage"],
    [["sofa", "Living room"], ["lamp", "Lighting"], ["armchair", "Reading corner"], ["ruler", "Drawings"], ["paint", "Finishes"], ["bed", "Bedroom"], ["home", "Completed home"], ["briefcase", "Office"]],
    "Studio",
  ),
  event_planner: c(
    [["6", "event types"], ["1", "planner per event"], ["2", "venue rounds"], ["100%", "costs listed in writing"]],
    [["Tell us the occasion", "Date, guests, city and budget range."], ["Concept", "Themes, venue options and a draft plan."], ["Lock vendors", "Décor, food, sound and photos are confirmed."], ["Event day", "One person runs the schedule so you can enjoy."]],
    [["Wedding", "A six-month planning timeline", "What to book first."], ["Birthday", "Themes that work indoors", "Simple ideas with big effect."], ["Corporate", "Running an offsite on time", "Buffers, travel and sound checks."]],
    [["How early should we book?", "Earlier dates give better venue choice."], ["Can you work with our vendors?", "Yes, tell us during planning."], ["Is the budget fixed?", "Changes are agreed in writing before spending."]],
    "Hosts should be in the photographs, not on the phone with vendors.",
    ["Weddings", "Birthdays", "Corporate", "Décor", "Music", "Venues"],
    [["party", "Celebration"], ["flower", "Floral décor"], ["mic", "Stage"], ["music", "Sound"], ["ticket", "Guest desk"], ["cake", "Cake moment"], ["lamp", "Lighting"], ["camera", "Memories"]],
  ),
  jewellery_shop: c(
    [["4", "collections"], ["1", "written bill with weight"], ["7", "days open"], ["2", "custom design sittings"]],
    [["Visit or message", "Tell us the occasion and budget."], ["See options", "Compare weight, purity and making charges."], ["Custom work", "Approve the design before making starts."], ["Collect", "Bill lists weight, purity and charges."]],
    [["Buying", "Reading a jewellery bill", "Weight, rate and making charges."], ["Care", "Keeping pieces bright", "Cleaning and storage at home."], ["Bridal", "Choosing a bridal set", "Start with the outfit and neckline."]],
    [["Is purity marked?", "Ask to see the marking and the bill."], ["Do you make custom pieces?", "Yes, after a design sitting."], ["Is exchange possible?", "Exchange terms are explained before purchase."]],
    "Trust is built by showing the weight, not by hiding the charges.",
    ["Bridal", "Daily wear", "Silver", "Custom", "Gifting", "Repair"],
    [["gem", "Bridal set"], ["sparkles", "New designs"], ["gift", "Gifting"], ["store", "Showroom"], ["flower", "Festive"], ["star", "Signature"], ["shield", "Locker service"], ["users", "Family counter"]],
  ),
  sweets_bakery: c(
    [["40+", "items made daily"], ["7", "days open"], ["6 AM", "first fresh batch"], ["1", "day notice for cakes"]],
    [["Choose", "Sweets, snacks, cakes or boxes."], ["Order", "Send quantity and date on WhatsApp."], ["We prepare fresh", "Made close to your pickup time."], ["Collect or delivery", "Packed and labelled."]],
    [["Festival", "Planning gift boxes early", "How much to order per family."], ["Storage", "Keeping sweets fresh", "What to refrigerate and for how long."], ["Cakes", "Choosing a cake size", "A simple guide by guest count."]],
    [["Do you take bulk orders?", "Yes, order a few days ahead."], ["Are eggless cakes available?", "Yes, choose eggless while ordering."], ["Can you pack for travel?", "Ask for travel-friendly packing."]],
    "Sweets taste best on the day they are made.",
    ["Mithai", "Namkeen", "Cakes", "Gift boxes", "Bulk orders", "Fresh daily"],
    [["cake", "Cake counter"], ["gift", "Gift boxes"], ["ice-cream", "Cold section"], ["coffee", "Snacks corner"], ["store", "Shop front"], ["chef-hat", "Kitchen"], ["package", "Packing"], ["party", "Festival display"]],
    "Our Makers",
  ),
  boutique_tailor: c(
    [["3", "fittings if needed"], ["7", "working days usual"], ["1", "measurement card saved"], ["6", "days open"]],
    [["Bring the idea", "Fabric, a photo or just the occasion."], ["Measure", "Measurements are taken and noted."], ["Stitch and fit", "Try it once before final finishing."], ["Deliver", "Pressed and packed on the agreed date."]],
    [["Fit", "What to wear to a fitting", "So the measurement is right."], ["Fabric", "Choosing cloth by season", "Cotton, silk and blends."], ["Wedding", "Booking stitching early", "Why the season fills up."]],
    [["Can I bring my own fabric?", "Yes, bring it with a little extra."], ["Do you alter old clothes?", "Yes, ask at the counter."], ["How long does stitching take?", "A date is written on your slip."]],
    "A good fit is remembered longer than a good price.",
    ["Blouses", "Suits", "Lehenga", "Alterations", "Embroidery", "Bridal"],
    [["scissors", "Cutting table"], ["shirt", "Finished work"], ["ruler", "Measurements"], ["sparkles", "Embroidery"], ["shopping-bag", "Ready collection"], ["flower", "Festive wear"], ["brush", "Design sketch"], ["store", "Boutique"]],
    "Our Tailors",
  ),
  agri_store: c(
    [["3", "crop seasons covered"], ["200+", "products listed"], ["6", "days open"], ["1", "counter for advice"]],
    [["Tell us the crop", "Acreage, season and the issue."], ["Get options", "Products with labels and prices."], ["Buy with bill", "Keep the bill and batch details."], ["Follow the label", "Use only as written on the pack."]],
    [["Season", "Before sowing checklist", "Seed, soil and water."], ["Storage", "Keeping inputs safely", "Away from food and children."], ["Records", "Writing down what was used", "Helps next season."]],
    [["Do you deliver to farms?", "Ask with your village and quantity."], ["Is advice guaranteed?", "No. Follow the label and local expert advice."], ["Which brands are stocked?", "Brands are listed at the counter."]],
    "Right product, right dose, right bill.",
    ["Seeds", "Fertiliser", "Tools", "Irrigation", "Feed", "Season advice"],
    [["leaf", "Seed shelf"], ["package", "Inputs store"], ["droplets", "Irrigation"], ["sun", "Season board"], ["truck", "Delivery"], ["store", "Shop front"], ["wrench", "Farm tools"], ["users", "Advice counter"]],
  ),
  banquet_hall: c(
    [["2", "event spaces"], ["800", "guests at most"], ["1", "planning visit"], ["7", "days for bookings"]],
    [["Check the date", "Send the date and guest count."], ["Visit", "Walk through the hall and lawn."], ["Choose a package", "Hall, food and décor options in writing."], ["Celebrate", "A coordinator is present on the day."]],
    [["Planning", "Hall or lawn", "Season and guest count decide."], ["Décor", "Ideas for a stage", "Simple layers that photograph well."], ["Checklist", "Before you pay the advance", "Power, parking, rooms and timings."]],
    [["Is outside catering allowed?", "Ask for the catering terms of each package."], ["Is parking available?", "Parking capacity is confirmed on the visit."], ["How is a date held?", "A written booking and advance confirm it."]],
    "A venue should make the family feel like guests at their own function.",
    ["Weddings", "Receptions", "Engagements", "Birthdays", "Conferences", "Lawns"],
    [["building", "Banquet hall"], ["palm", "Lawn"], ["flower", "Mandap"], ["utensils", "Dining area"], ["lamp", "Evening lights"], ["car", "Parking"], ["bed", "Guest rooms"], ["party", "Celebration"]],
  ),
};

// ------------------------------------------------------------------ pages

type Role = "home" | "about" | "offer" | "collection" | "pricing" | "gallery" | "team" | "schedule" | "reviews" | "journal" | "process" | "faq" | "info" | "booking" | "contact";

/** Order matters: the first matching rule wins ("How It Works" is a process page, not a gallery of work). */
const ROLE_RULES: [Role, RegExp][] = [
  ["home", /^home$/i],
  ["booking", /\bbook\b|appointment|reserv|admission|\border|enquir/i],
  ["contact", /contact|location|visit|direction/i],
  ["process", /process|how (it|we)|method/i],
  ["reviews", /review|testimonial|\bstories\b|results/i],
  ["pricing", /pric|member|package|plan|charge|offer|rates|festival box/i],
  ["team", /team|trainer|stylist|doctor|faculty|chef|artist|photographer|mechanic|tailor|maker|studio/i],
  ["schedule", /time|timing|batch|hours|schedule/i],
  ["journal", /journal|blog|update|news|guid|tips/i],
  ["faq", /faq|question/i],
  ["info", /information|facilit|amenit|area/i],
  ["about", /about|story|who we/i],
  ["gallery", /gallery|lookbook|portfolio|photo|experience|work|project/i],
  ["collection", /collection|product|brand|catalog/i],
];

export function pageRole(page: string): Role {
  return ROLE_RULES.find(([, re]) => re.test(page))?.[0] ?? "offer";
}

function expandPages(template: SiteTemplate, tier: Tier, content: CategoryContent): string[] {
  const pages = [...template.pages];
  if (!pages.some((p) => pageRole(p) === "contact")) pages.push("Contact");
  const contactAt = () => {
    const at = pages.findIndex((p) => templatePageSlug(p) === "contact");
    return at < 0 ? pages.length : at;
  };
  const d = template.demo;
  const candidates: [string, boolean][] = [
    ["About", true],
    [d.menu?.length ? "Menu" : "Services", Boolean(d.menu?.length || d.services?.length)],
    ["Gallery", true],
    ["How It Works", true],
    ["Pricing", Boolean(d.plans?.length)],
    ["Reviews", template.category !== "hospital_clinic"],
    [content.teamPage, Boolean(d.team?.length)],
    ["FAQ", true],
    ["Journal", true],
    ["Timings", Boolean(d.schedule?.length)],
    // Last resorts, for designs with little of their own (no team, plans or timings).
    [template.category === "hospital_clinic" ? "Appointments" : "Book a Visit", true],
  ];
  for (const [name, usable] of candidates) {
    if (pages.length >= PAGE_TARGET[tier]) break;
    const role = pageRole(name);
    if (!usable || pages.some((p) => templatePageSlug(p) === templatePageSlug(name) || pageRole(p) === role)) continue;
    pages.splice(contactAt(), 0, name);
  }
  return pages;
}

// ------------------------------------------------------------------ content

function expandDemo(template: SiteTemplate, content: CategoryContent): DemoContent {
  const d = template.demo;
  const gallery = [...d.gallery];
  for (const [icon, label] of content.gallery) {
    if (gallery.length >= 8) break;
    if (!gallery.some((g) => g.label.toLowerCase() === label.toLowerCase())) gallery.push({ icon, label });
  }
  const faqs = [...(d.faqs ?? [])];
  for (const [q, a] of content.faqs) {
    if (faqs.length >= 6) break;
    if (!faqs.some((f) => f.q.toLowerCase() === q.toLowerCase())) faqs.push({ q, a });
  }
  // Clinic samples never carry reviews.
  let testimonials = d.testimonials;
  if (template.category !== "hospital_clinic" && !testimonials?.length) {
    testimonials = [
      { quote: "Easy to reach, clear about the price and on time.", name: "A. Sharma", context: "Sample customer" },
      { quote: "They explained the options patiently and did what they promised.", name: "P. Verma", context: "Sample customer" },
    ];
  }
  return {
    ...d,
    gallery,
    faqs,
    testimonials,
    about: d.about ?? { text: d.intro, points: d.highlights.slice(0, 3).map((h) => `${h.title}: ${h.text}`) },
    stats: d.stats ?? content.stats.map(([value, label]) => ({ value, label })),
    process: d.process ?? content.process.map(([title, text]) => ({ title, text })),
    journal: d.journal ?? content.journal.map(([tag, title, excerpt], i) => ({ tag, title, excerpt, meta: `${3 + i} min read · Sample` })),
    quote: d.quote ?? { text: content.quote, by: "The founder", role: "Sample note" },
    ticker: d.ticker ?? content.ticker,
  };
}

// ------------------------------------------------------------------ sections

const TITLES: Record<SectionKind, { title: string; titleHi?: string; subtitle?: string }> = {
  highlights: { title: "Why people choose us", titleHi: "लोग हमें क्यों चुनते हैं" },
  about: { title: "A little about us", titleHi: "हमारे बारे में" },
  services: { title: "What we offer", titleHi: "हमारी सेवाएँ", subtitle: "Clear names and prices, so you know what to ask for." },
  pricing: { title: "Plans and prices", titleHi: "कीमत", subtitle: "Sample prices. The real ones come from the business." },
  menu: { title: "From our menu", titleHi: "मेन्यू" },
  team: { title: "The people you meet", titleHi: "हमारी टीम" },
  schedule: { title: "When to come", titleHi: "समय" },
  gallery: { title: "Take a closer look", titleHi: "गैलरी" },
  testimonials: { title: "In their words", titleHi: "ग्राहकों की राय" },
  faq: { title: "Before you ask", titleHi: "अक्सर पूछे जाने वाले सवाल" },
  cta: { title: "Ready when you are" },
  contact: { title: "Talk to us", titleHi: "संपर्क करें", subtitle: "Call, message or visit. We reply during opening hours." },
  stats: { title: "A few numbers", titleHi: "आँकड़े" },
  process: { title: "How it works", titleHi: "काम कैसे होता है", subtitle: "Four simple steps, with no surprises." },
  journal: { title: "Notes and guides", titleHi: "जानकारी" },
  quote: { title: "A note from us" },
  ticker: { title: "What we do" },
};

const VARIANTS: Partial<Record<SectionKind, SectionVariant[]>> = {
  highlights: ["a", "b", "c"],
  about: ["a", "b", "c"],
  services: ["a", "b", "c", "d"],
  pricing: ["a", "b"],
  menu: ["a", "b"],
  team: ["a", "b"],
  schedule: ["a", "b"],
  gallery: ["a", "b", "c", "d"],
  testimonials: ["a", "b"],
  faq: ["a", "b"],
  process: ["a", "b"],
  journal: ["a", "b"],
  stats: ["a", "b"],
  contact: ["a", "b"],
};

interface Spec {
  kind: SectionKind;
  limit?: number;
}

const HOME_PLANS: SectionKind[][] = [
  ["ticker", "highlights", "services", "stats", "about", "gallery", "process", "testimonials", "journal", "cta"],
  ["stats", "about", "services", "ticker", "gallery", "highlights", "process", "testimonials", "faq", "cta"],
  ["highlights", "gallery", "ticker", "about", "services", "process", "quote", "testimonials", "journal", "cta"],
];

const PAGE_PLANS: Record<Exclude<Role, "home">, SectionKind[]> = {
  about: ["about", "stats", "quote", "highlights", "team", "process", "gallery", "cta"],
  offer: ["services", "process", "highlights", "pricing", "faq", "cta"],
  collection: ["gallery", "ticker", "services", "highlights", "testimonials", "cta"],
  pricing: ["pricing", "services", "process", "faq", "cta"],
  gallery: ["gallery", "ticker", "quote", "testimonials", "cta"],
  team: ["team", "quote", "about", "stats", "cta"],
  schedule: ["schedule", "process", "faq", "cta"],
  reviews: ["testimonials", "stats", "gallery", "cta"],
  journal: ["journal", "quote", "faq", "cta"],
  process: ["process", "highlights", "stats", "faq", "cta"],
  faq: ["faq", "process", "cta"],
  info: ["highlights", "schedule", "faq", "gallery", "cta"],
  booking: ["contact", "process", "schedule", "faq"],
  contact: ["contact", "schedule", "faq", "gallery"],
};

function hasContent(kind: SectionKind, d: DemoContent): boolean {
  switch (kind) {
    case "services": return Boolean(d.services?.length);
    case "menu": return Boolean(d.menu?.length);
    case "pricing": return Boolean(d.plans?.length);
    case "team": return Boolean(d.team?.length);
    case "schedule": return Boolean(d.schedule?.length);
    case "testimonials": return Boolean(d.testimonials?.length);
    default: return true;
  }
}

const HOME_LIMITS: Partial<Record<SectionKind, number>> = { services: 6, menu: 3, gallery: 5, testimonials: 2 };

function composeSections(template: SiteTemplate, tier: Tier, pages: string[], d: DemoContent): SectionConfig[] {
  const seed = hashString(template.id);
  const authored = new Map<SectionKind, SectionConfig>();
  for (const s of template.sections) if (!authored.has(s.kind)) authored.set(s.kind, s);

  const build = (page: string, spec: Spec): SectionConfig => {
    const own = authored.get(spec.kind);
    const options = VARIANTS[spec.kind];
    const variant = own?.variant ?? (options ? options[hashString(`${template.id}:${spec.kind}`) % options.length] : undefined);
    const base = TITLES[spec.kind];
    const title = spec.kind === "cta" ? (own?.title ?? d.primaryCta) : (own?.title ?? base.title);
    return {
      kind: spec.kind,
      page,
      ...(variant ? { variant } : {}),
      title,
      titleHi: own?.titleHi ?? (spec.kind === "cta" ? d.primaryCtaHi : base.titleHi),
      subtitle: own?.subtitle ?? base.subtitle,
      ...(spec.limit ? { limit: spec.limit } : {}),
    };
  };

  const specsFor = (page: string): Spec[] => {
    const role = pageRole(page);
    let kinds: SectionKind[] = role === "home" ? HOME_PLANS[seed % HOME_PLANS.length] : PAGE_PLANS[role];
    // A menu takes the place of the services list for food businesses.
    if (d.menu?.length) kinds = kinds.map((k) => (k === "services" ? "menu" : k));
    if (role === "home" && tier === "basic") kinds = kinds.filter((k) => !["journal", "quote", "testimonials"].includes(k));
    const usable = kinds.filter((k) => hasContent(k, d));
    // Never leave a page thin: a design without that content still shows something useful.
    if (usable.length < 4 && role !== "home") usable.splice(Math.max(0, usable.length - 1), 0, ...(["gallery", "highlights", "process"] as const).filter((k) => !usable.includes(k)));
    return usable.map((kind) => (role === "home" && HOME_LIMITS[kind] ? { kind, limit: HOME_LIMITS[kind] } : { kind }));
  };

  // The main contact page is composed first, so every "enquire" button leads there.
  const main = pages.find((p) => templatePageSlug(p) === "contact") ?? pages.find((p) => pageRole(p) === "contact") ?? pages[pages.length - 1];
  return [main, ...pages.filter((p) => p !== main)].flatMap((page) => specsFor(page).map((spec) => build(page, spec)));
}

/** A few more layouts than the authored five, spread across designs by id. */
function heroFor(template: SiteTemplate): HeroVariant {
  const pick = hashString(`hero:${template.id}`) % 3;
  if (template.hero === "split") return (["split", "arch", "mosaic"] as const)[pick];
  if (template.hero === "editorial") return (["editorial", "mosaic", "poster"] as const)[pick];
  if (template.hero === "centered") return (["centered", "poster", "arch"] as const)[pick];
  return template.hero;
}

export function expandDesign(template: SiteTemplate, tier: Tier): SiteTemplate {
  const content = CONTENT[template.category];
  const demo = expandDemo(template, content);
  const pages = expandPages(template, tier, content);
  return {
    ...template,
    hero: heroFor(template),
    pages,
    demo,
    sections: composeSections(template, tier, pages, demo),
    pageMode: "multi",
  };
}
