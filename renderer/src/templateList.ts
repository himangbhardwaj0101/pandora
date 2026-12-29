// The starter templates: what someone in that line of work collects, as a project with collections and sub-collections
// (Himang, 2026-12-29). The first five show in the setup. `eg` are examples of what goes in, shown in words only.
import { hexOf } from './tint';

export type Template = { id: string; name: string; line: string; rule: string; color: string; /** the three papers on its folder, front one first (templateArt.ts) */ art: string[]; inside: { name: string; inside: string[]; eg: string[] }[] };
const tint = (h: number) => hexOf(0.72, 0.15, h);

export const TEMPLATES: Template[] = [
  { id: "ui-ux", name: "UI/UX Design", line: "Every screen and swipe you wish you’d designed.", rule: "Several screens make a flow, one is a screen, and part of one is a component.", color: tint(300), art: ["btn", "ui", "dash"], inside: [
    { name: "Flows", inside: ["Onboarding", "Checkout", "Invites", "Cancellation"], eg: ["Screen recording of a language app’s first five minutes", "Screenshots of a four-step checkout"] },
    { name: "Screens", inside: ["Dashboards", "Landing Pages", "Pricing", "Settings", "Profiles"], eg: ["Screenshot of a budgeting app’s dashboard", "Link to a pricing page that’s easy to compare"] },
    { name: "Components", inside: ["Buttons", "Forms", "Navigation", "Cards", "Modals"], eg: ["A date picker that works well on a phone", "A side menu that shrinks to icons"] },
    { name: "States", inside: ["Empty States", "Errors", "Success"], eg: ["A friendly “no results” screen", "A payment error that says how to fix it"] },
    { name: "Motion", inside: ["Transitions", "Hover Effects", "Scroll Effects", "Gestures", "Loaders"], eg: ["Clip of a card growing into a full page", "CSS for an underline that slides in on hover"] },
    { name: "Visual Style", inside: ["Colours", "Typography", "Icons", "Illustrations"], eg: ["Colour palette from a sleep app", "A rounded icon set"] },
  ] },
  { id: "graphic-design", name: "Graphic Design", line: "Logos, type and packaging you can’t stop looking at.", rule: "One mark is a logo. A brand’s whole look is Brand Identity.", color: tint(25), art: ["big", "type", "logo"], inside: [
    { name: "Logos", inside: ["Wordmarks", "Symbols", "Monograms", "Mascots"], eg: ["An old airline symbol", "A bakery’s hand-drawn wordmark"] },
    { name: "Brand Identity", inside: ["Food & Drink", "Fashion & Beauty", "Tech", "Arts & Culture"], eg: ["Link to a coffee brand’s full case study", "A museum’s online brand guide"] },
    { name: "Print", inside: ["Posters", "Book Covers", "Magazines", "Menus"], eg: ["Photo of a gig poster", "A magazine spread with a giant headline"] },
    { name: "Packaging", inside: ["Bottles", "Jars", "Cans", "Boxes", "Pouches"], eg: ["Photo of a hot sauce bottle", "Video of a gift box opening"] },
    { name: "Typography", inside: ["Fonts", "Font Pairings", "Lettering"], eg: ["Link to a typeface to try", "Photo of painted letters on a shop window"] },
    { name: "Colours & Textures", inside: ["Palettes", "Gradients", "Patterns", "Textures"], eg: ["Palette from a 1970s matchbox", "Scan of crumpled paper"] },
  ] },
  { id: "coding", name: "Coding", line: "The snippets and fixes you’d otherwise look up twice.", rule: "Paste it: Snippets. Install it: Tools. Read it: Guides. It broke: Bug Fixes.", color: tint(160), art: ["doc", "code", "term"], inside: [
    { name: "Snippets", inside: ["Front End", "Back End", "Database", "Terminal", "AI Prompts"], eg: ["CSS that centres anything", "A Git command that undoes the last commit"] },
    { name: "Bug Fixes", inside: [], eg: ["Forum answer that solved a login error", "Note on why dates showed up a day early"] },
    { name: "Tools", inside: ["Libraries", "APIs", "Editor Setup"], eg: ["Link to a charting library", "Screenshot of a calm editor theme"] },
    { name: "System Design", inside: ["Project Structure", "Data Models", "Infrastructure"], eg: ["Diagram of a chat app’s servers", "A clean folder layout"] },
    { name: "Guides", inside: ["Docs", "Tutorials", "Cheat Sheets"], eg: ["Docs page on caching", "A regex cheat sheet"] },
    { name: "Cool Projects", inside: ["Apps", "Games", "Bots", "Portfolios"], eg: ["A tiny weather app someone built in a weekend", "A portfolio that looks like an old desktop"] },
  ] },
  { id: "marketing", name: "Marketing & Social", line: "Posts, ads and emails that made you stop scrolling.", rule: "If someone paid to show it, it’s an ad. If you only want the words, it’s Copywriting.", color: tint(50), art: ["post:9", "big", "doc"], inside: [
    { name: "Social Posts", inside: ["Short Videos", "Carousels", "Thumbnails", "Text Posts", "Sounds"], eg: ["A carousel that teaches one thing in five slides", "A song clip that’s in every other video"] },
    { name: "Ads", inside: ["Online Ads", "TV Ads", "Billboards", "Print Ads"], eg: ["Screenshot of a four-word online ad", "Photo of a funny billboard"] },
    { name: "Emails", inside: ["Welcome Emails", "Newsletters", "Offers", "Reminders"], eg: ["A welcome email that sounds like a person", "A cart reminder with a good joke"] },
    { name: "Web Pages", inside: ["Landing Pages", "Product Pages", "About Pages"], eg: ["A landing page with a ten-second demo", "A small shop’s About page"] },
    { name: "Copywriting", inside: ["Hooks", "Headlines", "Taglines", "Calls to Action"], eg: ["The first line of a post you couldn’t skip", "A button that says more than “Buy now”"] },
    { name: "Campaigns", inside: ["Launches", "Sales", "Giveaways", "Collabs"], eg: ["Case study of a sneaker launch", "A cafe and a bookshop teaming up for a weekend"] },
  ] },
  { id: "video-motion", name: "Video & Motion", line: "Shots, cuts and sounds to borrow for your next edit.", rule: "Words on screen go in Titles & Text, even when they move.", color: tint(265), art: ["title", "play:3", "wave"], inside: [
    { name: "Shots", inside: ["Framing", "Camera Moves", "Lighting"], eg: ["Still of a character framed by a doorway", "Clip of a slow push-in"] },
    { name: "Editing", inside: ["Transitions", "Montages", "Speed Ramps", "Split Screens"], eg: ["A cut from a spinning coin to a spinning wheel", "A training montage set to drums"] },
    { name: "Titles & Text", inside: ["Title Cards", "Captions", "Lower Thirds", "Credits"], eg: ["A documentary’s title card", "Captions that pop in word by word"] },
    { name: "Motion Graphics", inside: ["Logos", "Characters", "Charts", "Backgrounds"], eg: ["A logo that folds into place", "An animated bar chart"] },
    { name: "Colour Grades", inside: [], eg: ["Film still with teal shadows", "Palette from a desert scene"] },
    { name: "Sound", inside: ["Music", "Sound Effects", "Voiceovers"], eg: ["A soft whoosh", "A slow piano track"] },
  ] },
  { id: "illustration", name: "Illustration", line: "References for drawing anything, even hands.", rule: "Photos of real things go in People, Nature or Places & Props. Other artists’ work goes in Art Styles.", color: tint(325), art: ["pal", "sketch", "figure"], inside: [
    { name: "People", inside: ["Faces", "Hands", "Poses", "Clothing"], eg: ["A hand holding a cup from four angles", "Video of a dancer turning slowly"] },
    { name: "Nature", inside: ["Animals", "Plants", "Water", "Skies"], eg: ["Slow-motion clip of a crow landing", "Photo of sunlight inside a wave"] },
    { name: "Places & Props", inside: ["Streets", "Buildings", "Rooms", "Vehicles", "Furniture"], eg: ["Photo of a narrow market street", "A scooter seen from every side"] },
    { name: "Art Styles", inside: ["Line Art", "Flat Colour", "Painterly", "Pixel Art", "3D"], eg: ["A picture book page in loose ink lines", "A hand-painted film background"] },
    { name: "Colour & Light", inside: ["Palettes", "Light & Shadow"], eg: ["Palette from a night market photo", "Window light falling across a floor"] },
    { name: "Techniques", inside: ["Tutorials", "Brushes", "Timelapses"], eg: ["Video lesson on drawing folded cloth", "Link to a pencil brush pack"] },
  ] },
  { id: "photography", name: "Photography", line: "Ideas to try on your next shoot, from lighting to final edit.", rule: "Ask what you’d copy: the light, the pose, the framing, the spot, the styling or the edit.", color: tint(230), art: ["bw", "photo:7", "pal"], inside: [
    { name: "Lighting", inside: ["Window Light", "Golden Hour", "Studio Setups", "Night"], eg: ["Diagram of a two-light portrait setup", "A portrait taken beside a window"] },
    { name: "Poses", inside: ["Solo", "Couples", "Families", "Teams"], eg: ["Someone sitting relaxed on stone steps", "A team photo with staggered heights"] },
    { name: "Composition", inside: [], eg: ["A tiny figure against a huge wall", "A street seen through an arch"] },
    { name: "Locations", inside: ["City", "Nature", "Indoors", "Backdrops"], eg: ["Map link to a quiet rooftop", "A hand-painted canvas backdrop"] },
    { name: "Styling", inside: ["Outfits", "Hair & Makeup", "Props"], eg: ["Outfits in matching earth tones", "A stack of old suitcases"] },
    { name: "Edit Styles", inside: ["Film Look", "Bright & Airy", "Dark & Moody", "Black & White"], eg: ["Before and after of a faded film edit", "A high-contrast black and white portrait"] },
  ] },
  { id: "writing", name: "Writing", line: "Faces, places and lines that could grow into a story.", rule: "If it sparks a story, use Story Ideas. If it checks a fact, use Research.", color: tint(85), art: ["photo:6", "quote", "doc"], inside: [
    { name: "Characters", inside: ["Faces", "Clothes", "Names", "Voices"], eg: ["Old photo of a woman with a fearless stare", "Sound clip of a Glasgow accent"] },
    { name: "Places", inside: ["Cities", "Nature", "Rooms"], eg: ["Photo of a cluttered repair shop", "Recording of a forest at night"] },
    { name: "Favourite Lines", inside: ["Openings", "Dialogue", "Descriptions", "Endings"], eg: ["The first line of a novel you loved", "A quick argument from a film"] },
    { name: "Story Ideas", inside: ["Strange News", "Overheard", "Dreams", "What Ifs"], eg: ["Article about a man who lived in an airport", "Something you heard on the bus"] },
    { name: "Research", inside: ["Facts & Figures", "Interviews", "Maps", "Timelines"], eg: ["Interview with a lighthouse keeper", "A street map from 1890"] },
    { name: "Writing Advice", inside: ["Plot", "Style", "Grammar", "Routines"], eg: ["Diagram of a three-act plot", "Video on cutting extra words"] },
  ] },
  { id: "fashion", name: "Fashion & Style", line: "From whole outfits down to the last button.", rule: "A full outfit is a look, one piece goes in Clothes or Accessories, and part of a piece goes in Details.", color: tint(355), art: ["pal", "figure", "cloth"], inside: [
    { name: "Looks", inside: ["Street Style", "Runway", "Red Carpet", "Film & TV", "Magazine Shoots"], eg: ["Street photo of a layered winter outfit", "A costume from a 1960s film"] },
    { name: "Clothes", inside: ["Tops", "Bottoms", "Dresses", "Suits", "Coats"], eg: ["High-waisted wide trousers", "A cropped wool coat"] },
    { name: "Accessories", inside: ["Shoes", "Bags", "Jewelry", "Hats"], eg: ["A woven leather bag", "Chunky silver rings"] },
    { name: "Details", inside: ["Collars", "Sleeves", "Pockets", "Buttons & Zippers"], eg: ["Close-up of a hidden zipper", "A sleeve gathered at the wrist"] },
    { name: "Fabric & Colour", inside: ["Fabrics", "Prints", "Embroidery", "Palettes"], eg: ["A block print from Jaipur", "Palette from faded denim"] },
    { name: "Hair & Makeup", inside: ["Hair", "Makeup", "Nails"], eg: ["Video of a low braided bun", "Close-up of graphic eyeliner"] },
  ] },
  { id: "travel", name: "Travel", line: "Where to go, and what to eat when you get there.", rule: "Destinations is for choosing where to go. The rest is for planning once you’ve chosen.", color: tint(195), art: ["ticket", "photo:4", "map"], inside: [
    { name: "Destinations", inside: ["Africa", "Americas", "Asia", "Europe", "Oceania"], eg: ["Drone video of the Faroe Islands", "Article on small towns in Japan"] },
    { name: "Stays", inside: ["Hotels", "Hostels", "Rentals", "Campsites"], eg: ["Link to a lighthouse you can rent", "A hostel with a rooftop kitchen"] },
    { name: "Food & Drink", inside: ["Restaurants", "Street Food", "Cafes", "Bars"], eg: ["Video of a noodle stall in Hanoi", "Map link to a courtyard cafe"] },
    { name: "Things to Do", inside: ["Sights", "Hikes", "Classes", "Shopping", "Festivals"], eg: ["Photo of a coastal trail", "Dates for a lantern festival"] },
    { name: "Getting Around", inside: ["Flights", "Trains", "Road Trips", "City Transit"], eg: ["Route map of a scenic train", "Screenshot of a metro map"] },
    { name: "Travel Tips", inside: ["Packing", "Phrases", "Money", "Visas"], eg: ["Video on packing a week into a carry-on", "Sound clip of “thank you” in Thai"] },
  ] },
];
/** What people keep in a collection that came from a template, while it is empty. */
export const examplesFor = (project: string | undefined, name: string) => TEMPLATES.find((t) => t.id === project)?.inside.find((c) => c.name === name)?.eg ?? [];
