/**
 * Demo data for Grabbit Campus at DTU.
 *
 * All outlets, people and locations below are FICTIONAL SAMPLES created for
 * this concept prototype. They are not real DTU vendors or Swiggy partners,
 * and campus locations are simplified/illustrative, not an official map.
 */
import type { FoodCategory } from "@/lib/constants";

export const CAMPUS = {
  code: "DTU",
  name: "Delhi Technological University",
  short_name: "DTU",
  city: "New Delhi",
  address: "Shahbad Daulatpur, Bawana Road, Delhi 110042",
};

export const ZONES = [
  { key: "core", name: "Zone A · Academic core", description: "Academic blocks, library, admin block", delivery_fee: 15, eta_minutes: 10, max_distance_m: 900 },
  { key: "hostels", name: "Zone B · Hostels", description: "Hostel clusters and sports complex", delivery_fee: 20, eta_minutes: 14, max_distance_m: 1400 },
  { key: "outer", name: "Zone C · Outer campus", description: "Main gate, open-air theatre, outer lawns", delivery_fee: 25, eta_minutes: 18, max_distance_m: 2000 },
] as const;

export type ZoneKey = (typeof ZONES)[number]["key"];

/** Simplified campus map (0..100 coordinates). Sample names, not an official layout. */
export const LOCATIONS: { key: string; name: string; kind: string; zone: ZoneKey; x: number; y: number; pickup?: boolean; delivery?: boolean; description?: string }[] = [
  { key: "food_court", name: "Central Food Court", kind: "food_court", zone: "core", x: 48, y: 46, pickup: true, delivery: false, description: "Counters 1–6, ground floor" },
  { key: "library", name: "Central Library", kind: "library", zone: "core", x: 36, y: 34, pickup: true, description: "Library plaza kiosk" },
  { key: "ab1", name: "Academic Block 1", kind: "academic", zone: "core", x: 30, y: 52, description: "Lecture halls 101–124" },
  { key: "ab3", name: "Academic Block 3", kind: "academic", zone: "core", x: 58, y: 30, pickup: true, description: "Café street, east wing" },
  { key: "ab6", name: "Academic Block 6", kind: "academic", zone: "core", x: 66, y: 44, description: "Labs and seminar rooms" },
  { key: "admin", name: "Admin Block", kind: "admin", zone: "core", x: 42, y: 22, description: "Reception, accounts" },
  { key: "hostel_a", name: "Hostel Cluster A (Boys)", kind: "hostel", zone: "hostels", x: 20, y: 74, pickup: true, description: "Night canteen at block A1" },
  { key: "hostel_b", name: "Hostel Cluster B (Boys)", kind: "hostel", zone: "hostels", x: 36, y: 82, description: "Common room entrance" },
  { key: "hostel_c", name: "Hostel Cluster C (Girls)", kind: "hostel", zone: "hostels", x: 70, y: 78, description: "Visitor desk handoff" },
  { key: "sports", name: "Sports Complex", kind: "sports", zone: "hostels", x: 82, y: 60, pickup: true, description: "Near the main courts" },
  { key: "gate", name: "Main Gate", kind: "gate", zone: "outer", x: 12, y: 16, description: "Security desk" },
  { key: "oat", name: "Open Air Theatre", kind: "academic", zone: "outer", x: 88, y: 26, description: "Event lawns" },
];

type V = { name: string; price: number; default?: boolean };
type A = { name: string; price: number; veg?: boolean };
export interface SeedItem {
  name: string;
  description: string;
  price: number;
  img: string;
  veg: boolean;
  cat: FoodCategory;
  tags?: string[];
  prep: number;
  rating?: number;
  variants?: V[];
  addons?: A[];
  unavailable?: boolean;
}
export interface SeedOutlet {
  key: string;
  owner: string; // merchant account key
  name: string;
  slug: string;
  tagline: string;
  description: string;
  cuisines: string[];
  banner: string;
  color: string;
  rating: number;
  ratingCount: number;
  location: string;
  hours: { opens: string; closes: string };
  config: {
    avg_prep_minutes: number;
    slot_interval_minutes: number;
    max_orders_per_slot: number;
    max_concurrent_preparing: number;
    min_order_value: number;
    packaging_fee: number;
    supports_delivery: boolean;
    accepts_cash: boolean;
    batch_window_minutes: number;
  };
  featured?: boolean;
  paused?: string; // closure note when the outlet starts paused
  categories: { name: string; items: SeedItem[] }[];
}

const img = (n: string) => `/images/food/${n}.jpg`;
const naan: A = { name: "Extra butter naan", price: 30 };
const raita: A = { name: "Boondi raita", price: 30 };
const gulab: A = { name: "Gulab jamun (2 pcs)", price: 40 };
const cheese: A = { name: "Extra cheese", price: 30 };
const dip: A = { name: "Peri peri dip", price: 20 };
const shot: A = { name: "Extra espresso shot", price: 30 };
const oat: A = { name: "Oat milk", price: 40 };

export const OUTLETS: SeedOutlet[] = [
  {
    key: "spice",
    owner: "merchant",
    name: "Spice Route Kitchen",
    slug: "spice-route-kitchen",
    tagline: "North Indian thalis, curries & dum biryani",
    description: "Home-style North Indian meals cooked fresh through the day. Lunch thalis are our most-booked slot — order ahead and skip the counter.",
    cuisines: ["North Indian", "Biryani", "Thalis"],
    banner: "/images/banners/spice-route.jpg",
    color: "#E2551B",
    rating: 4.4,
    ratingCount: 1240,
    location: "food_court",
    hours: { opens: "08:00", closes: "23:00" },
    config: { avg_prep_minutes: 15, slot_interval_minutes: 10, max_orders_per_slot: 4, max_concurrent_preparing: 5, min_order_value: 0, packaging_fee: 10, supports_delivery: true, accepts_cash: true, batch_window_minutes: 10 },
    featured: true,
    categories: [
      {
        name: "Thalis & Meals",
        items: [
          { name: "Deluxe Veg Thali", description: "Paneer of the day, dal makhani, seasonal sabzi, jeera rice, 2 rotis, salad and gulab jamun.", price: 149, img: img("veg-thali"), veg: true, cat: "north_indian", tags: ["bestseller", "combo"], prep: 12, rating: 4.5, addons: [naan, raita] },
          { name: "Rajma Chawal Mini Meal", description: "Slow-cooked Punjabi rajma with steamed rice, pickle and onion salad.", price: 99, img: img("rajma-chawal"), veg: true, cat: "north_indian", tags: ["budget", "combo"], prep: 8, rating: 4.3, addons: [raita] },
          { name: "Dal Makhani & Jeera Rice", description: "Overnight black dal finished with butter and cream, served with jeera rice.", price: 129, img: img("dal-makhani"), veg: true, cat: "north_indian", tags: ["budget"], prep: 10, rating: 4.4, addons: [naan, raita] },
        ],
      },
      {
        name: "Curries",
        items: [
          { name: "Paneer Butter Masala + 2 Naan", description: "Soft paneer in a rich tomato-cashew gravy with two butter naans.", price: 179, img: img("paneer-butter-masala"), veg: true, cat: "north_indian", tags: ["bestseller"], prep: 15, rating: 4.6, addons: [naan, raita] },
          { name: "Butter Chicken + Naan", description: "Tandoori chicken simmered in velvety makhani gravy, with a butter naan.", price: 229, img: img("butter-chicken"), veg: false, cat: "north_indian", tags: ["bestseller"], prep: 18, rating: 4.7, addons: [naan, raita] },
          { name: "Chicken Curry Rice Bowl", description: "Homestyle chicken curry over steamed rice. Quick, filling, lecture-friendly.", price: 169, img: img("chicken-curry-rice"), veg: false, cat: "north_indian", tags: ["fast"], prep: 10, rating: 4.3 },
        ],
      },
      {
        name: "Tandoor",
        items: [
          { name: "Paneer Tikka", description: "Chargrilled paneer, peppers and onion in a smoky ajwain marinade, with mint chutney.", price: 189, img: img("paneer-tikka"), veg: true, cat: "north_indian", prep: 15, rating: 4.5, variants: [{ name: "6 pcs", price: 189, default: true }, { name: "9 pcs", price: 259 }] },
          { name: "Chicken Tikka", description: "Tandoor-roasted chicken thigh with lemon, onion rings and green chutney.", price: 219, img: img("chicken-tikka"), veg: false, cat: "north_indian", tags: ["spicy"], prep: 18, rating: 4.6, variants: [{ name: "6 pcs", price: 219, default: true }, { name: "9 pcs", price: 299 }] },
        ],
      },
      {
        name: "Dum Biryani",
        items: [
          { name: "Chicken Dum Biryani", description: "Long-grain basmati layered with spiced chicken, sealed and slow-cooked. With raita.", price: 199, img: img("chicken-biryani"), veg: false, cat: "north_indian", tags: ["bestseller"], prep: 15, rating: 4.6, variants: [{ name: "Half", price: 199, default: true }, { name: "Full", price: 319 }], addons: [raita, gulab] },
          { name: "Veg Dum Biryani", description: "Garden vegetables and paneer in fragrant dum-cooked basmati. With raita.", price: 159, img: img("veg-biryani"), veg: true, cat: "north_indian", prep: 15, rating: 4.3, variants: [{ name: "Half", price: 159, default: true }, { name: "Full", price: 259 }], addons: [raita, gulab] },
          { name: "Hyderabadi Biryani Feast", description: "Full portion of Hyderabadi-style chicken biryani with salan, raita and a boiled egg. Serves 2.", price: 349, img: img("hyderabadi-biryani"), veg: false, cat: "north_indian", tags: ["chef_special", "combo"], prep: 20, rating: 4.7 },
        ],
      },
    ],
  },
  {
    key: "dakshin",
    owner: "merchant2",
    name: "Dakshin Express",
    slug: "dakshin-express",
    tagline: "Crisp dosas, soft idlis & filter kaapi",
    description: "South Indian breakfasts all day and Mumbai street snacks after 4. The fastest kitchen on campus — most orders are ready in under 10 minutes.",
    cuisines: ["South Indian", "Street Food", "Chai"],
    banner: "/images/food/masala-dosa.jpg",
    color: "#2E7D32",
    rating: 4.5,
    ratingCount: 980,
    location: "food_court",
    hours: { opens: "07:30", closes: "22:30" },
    config: { avg_prep_minutes: 8, slot_interval_minutes: 10, max_orders_per_slot: 10, max_concurrent_preparing: 8, min_order_value: 0, packaging_fee: 5, supports_delivery: true, accepts_cash: true, batch_window_minutes: 10 },
    featured: true,
    categories: [
      {
        name: "Dosa & Idli",
        items: [
          { name: "Masala Dosa", description: "Golden, paper-thin dosa with spiced potato masala, coconut chutney and sambar.", price: 89, img: img("masala-dosa"), veg: true, cat: "south_indian", tags: ["bestseller", "fast"], prep: 8, rating: 4.6, variants: [{ name: "Classic", price: 89, default: true }, { name: "Mysore (spicy red chutney)", price: 109 }, { name: "Cheese", price: 119 }], addons: [{ name: "Extra sambar", price: 15 }] },
          { name: "Idli Sambar (3 pcs)", description: "Steamed rice-lentil idlis with sambar and two chutneys.", price: 59, img: img("idli-sambar"), veg: true, cat: "south_indian", tags: ["budget", "fast"], prep: 5, rating: 4.4 },
          { name: "Idli Vada Combo", description: "Two idlis and a crispy medu vada with sambar and chutneys.", price: 85, img: img("idli-vada"), veg: true, cat: "south_indian", tags: ["combo"], prep: 6, rating: 4.5 },
          { name: "Tomato Rice Bowl", description: "Tangy South Indian tomato rice with peanuts and curry leaves, papad on the side.", price: 85, img: img("tomato-rice"), veg: true, cat: "south_indian", tags: ["budget"], prep: 6, rating: 4.2 },
        ],
      },
      {
        name: "Street Snacks",
        items: [
          { name: "Pav Bhaji", description: "Buttery mashed-vegetable bhaji with two toasted pav, onions and lemon.", price: 99, img: img("pav-bhaji"), veg: true, cat: "snacks", tags: ["bestseller"], prep: 8, rating: 4.5, addons: [{ name: "Extra pav", price: 20 }] },
          { name: "Misal Pav", description: "Spicy sprouted-moth curry topped with farsan, with soft pav.", price: 89, img: img("misal-pav"), veg: true, cat: "snacks", tags: ["spicy"], prep: 7, rating: 4.3 },
          { name: "Samosa (2 pcs)", description: "Flaky pastry stuffed with spiced potato and peas, with tamarind and mint chutney.", price: 39, img: img("samosa"), veg: true, cat: "snacks", tags: ["budget", "fast"], prep: 3, rating: 4.4 },
          { name: "Papdi Chaat", description: "Crisp papdi, potatoes and chickpeas with yoghurt, chutneys and sev.", price: 69, img: img("papdi-chaat"), veg: true, cat: "snacks", prep: 5, rating: 4.3 },
        ],
      },
      {
        name: "Chai & Kaapi",
        items: [
          { name: "Masala Chai", description: "Strong kadak chai brewed with ginger and cardamom.", price: 25, img: img("masala-chai"), veg: true, cat: "beverages", tags: ["budget", "fast"], prep: 3, rating: 4.6 },
          { name: "Filter Coffee", description: "Chicory-blend decoction with frothy hot milk, served in a dabarah.", price: 35, img: img("filter-coffee"), veg: true, cat: "beverages", tags: ["fast"], prep: 3, rating: 4.5 },
        ],
      },
    ],
  },
  {
    key: "wok",
    owner: "merchant3",
    name: "Wok This Way",
    slug: "wok-this-way",
    tagline: "Indo-Chinese, momos & noodle bowls",
    description: "Fiery Indo-Chinese from a high-flame wok: hakka noodles, fried rice, chilli chicken and steamed momos.",
    cuisines: ["Chinese", "Momos", "Asian bowls"],
    banner: "/images/banners/wok.jpg",
    color: "#C62828",
    rating: 4.3,
    ratingCount: 760,
    location: "ab6",
    hours: { opens: "11:00", closes: "23:00" },
    config: { avg_prep_minutes: 12, slot_interval_minutes: 10, max_orders_per_slot: 6, max_concurrent_preparing: 5, min_order_value: 0, packaging_fee: 10, supports_delivery: true, accepts_cash: false, batch_window_minutes: 15 },
    categories: [
      {
        name: "Noodles & Rice",
        items: [
          { name: "Veg Hakka Noodles", description: "Wok-tossed noodles with cabbage, carrot, capsicum and spring onion.", price: 119, img: img("veg-hakka-noodles"), veg: true, cat: "chinese", tags: ["bestseller"], prep: 10, rating: 4.3, variants: [{ name: "Regular", price: 119, default: true }, { name: "Schezwan", price: 129 }] },
          { name: "Chicken Hakka Noodles", description: "Hakka noodles tossed with shredded chicken, soy and chilli oil.", price: 149, img: img("chicken-hakka-noodles"), veg: false, cat: "chinese", prep: 12, rating: 4.4 },
          { name: "Veg Fried Rice", description: "Smoky wok-fried rice with vegetables and spring onion.", price: 109, img: img("veg-fried-rice"), veg: true, cat: "chinese", tags: ["budget"], prep: 10, rating: 4.2, variants: [{ name: "Regular", price: 109, default: true }, { name: "Egg", price: 129 }] },
          { name: "Khow Suey Bowl", description: "Burmese coconut curry noodles with crunchy toppings, lime and chilli.", price: 189, img: img("khow-suey"), veg: true, cat: "chinese", tags: ["chef_special"], prep: 14, rating: 4.6 },
          { name: "Spicy Chicken Ramen", description: "Rich broth, noodles, soft egg, chicken and greens.", price: 219, img: img("ramen"), veg: false, cat: "chinese", tags: ["new", "spicy"], prep: 15, rating: 4.5 },
        ],
      },
      {
        name: "Starters & Momos",
        items: [
          { name: "Chilli Chicken Dry", description: "Crispy chicken tossed with peppers, onion and a hot soy-chilli glaze.", price: 179, img: img("chilli-chicken"), veg: false, cat: "chinese", tags: ["bestseller", "spicy"], prep: 12, rating: 4.5 },
          { name: "Steamed Veg Momos", description: "Eight delicate dumplings with spiced vegetable filling and fiery red chutney.", price: 89, img: img("veg-momos"), veg: true, cat: "chinese", tags: ["budget"], prep: 10, rating: 4.4, variants: [{ name: "Steamed", price: 89, default: true }, { name: "Fried", price: 99 }, { name: "Tandoori", price: 119 }] },
          { name: "Chicken Momos", description: "Eight juicy chicken dumplings with red chutney and mayo dip.", price: 109, img: img("chicken-momos"), veg: false, cat: "chinese", prep: 10, rating: 4.5, variants: [{ name: "Steamed", price: 109, default: true }, { name: "Fried", price: 119 }] },
          { name: "Veg Spring Rolls", description: "Four crisp rolls stuffed with glass noodles and vegetables.", price: 99, img: img("spring-rolls"), veg: true, cat: "chinese", prep: 8, rating: 4.1 },
          { name: "Egg Masala Maggi", description: "Campus-classic masala Maggi with egg, onion and chilli.", price: 69, img: img("masala-maggi"), veg: false, cat: "snacks", tags: ["budget", "fast"], prep: 6, rating: 4.4 },
        ],
      },
    ],
  },
  {
    key: "stack",
    owner: "merchant4",
    name: "Stack & Bun",
    slug: "stack-and-bun",
    tagline: "Smash burgers, loaded fries & thick shakes",
    description: "Griddle-smashed burgers on toasted brioche, hand-cut fries and proper thick shakes.",
    cuisines: ["Burgers", "Fries", "Shakes"],
    banner: "/images/food/slider-duo.jpg",
    color: "#F59E0B",
    rating: 4.4,
    ratingCount: 1105,
    location: "sports",
    hours: { opens: "11:00", closes: "23:30" },
    config: { avg_prep_minutes: 10, slot_interval_minutes: 10, max_orders_per_slot: 8, max_concurrent_preparing: 6, min_order_value: 0, packaging_fee: 10, supports_delivery: true, accepts_cash: true, batch_window_minutes: 10 },
    featured: true,
    categories: [
      {
        name: "Burgers",
        items: [
          { name: "Classic Veg Burger", description: "Crispy veg patty, lettuce, tomato, onion and house sauce on a toasted bun.", price: 99, img: img("classic-veg-burger"), veg: true, cat: "burgers", tags: ["budget"], prep: 8, rating: 4.2, addons: [cheese] },
          { name: "Double Smash Burger", description: "Two smashed chicken patties, double cheese, pickles and smash sauce.", price: 219, img: img("double-smash-burger"), veg: false, cat: "burgers", tags: ["bestseller", "chef_special"], prep: 12, rating: 4.7, addons: [cheese, { name: "Fried egg", price: 25, veg: false }] },
          { name: "Crispy Chicken Burger", description: "Buttermilk fried chicken, slaw and sriracha mayo on brioche.", price: 179, img: img("crispy-chicken-burger"), veg: false, cat: "burgers", tags: ["bestseller"], prep: 10, rating: 4.5, addons: [cheese] },
          { name: "Peri Peri Paneer Burger", description: "Grilled peri peri paneer slab, onions, lettuce and chipotle mayo.", price: 159, img: img("paneer-burger"), veg: true, cat: "burgers", tags: ["spicy"], prep: 10, rating: 4.3, addons: [cheese] },
          { name: "Cheese Burst Burger", description: "Chicken patty, molten cheese, caramelised onions and burger sauce.", price: 199, img: img("cheese-burger"), veg: false, cat: "burgers", prep: 10, rating: 4.4, addons: [cheese] },
          { name: "Slider Duo", description: "Two mini burgers — one veg, one chicken — for when you can't decide.", price: 169, img: img("slider-duo"), veg: false, cat: "burgers", tags: ["new"], prep: 10, rating: 4.3 },
        ],
      },
      {
        name: "Combos",
        items: [
          { name: "Burger + Fries + Shake", description: "Crispy chicken burger, salted fries and a regular Oreo shake.", price: 289, img: img("burger-fries-combo"), veg: false, cat: "burgers", tags: ["combo", "bestseller"], prep: 12, rating: 4.6 },
        ],
      },
      {
        name: "Fries & Shakes",
        items: [
          { name: "Classic Salted Fries", description: "Hand-cut fries, sea salt.", price: 79, img: img("salted-fries"), veg: true, cat: "snacks", tags: ["budget", "fast"], prep: 6, rating: 4.3, variants: [{ name: "Regular", price: 79, default: true }, { name: "Large", price: 109 }], addons: [dip] },
          { name: "Peri Peri Fries", description: "Fries tossed in peri peri spice with a creamy dip.", price: 99, img: img("peri-peri-fries"), veg: true, cat: "snacks", tags: ["spicy"], prep: 6, rating: 4.4, variants: [{ name: "Regular", price: 99, default: true }, { name: "Large", price: 129 }] },
          { name: "Masala Loaded Fries", description: "Fries with cheese sauce, jalapeños and chaat masala.", price: 129, img: img("masala-fries"), veg: true, cat: "snacks", prep: 7, rating: 4.4 },
          { name: "Oreo Thick Shake", description: "Vanilla ice cream blended with Oreo, topped with whipped cream.", price: 129, img: img("oreo-shake"), veg: true, cat: "beverages", tags: ["bestseller"], prep: 5, rating: 4.7 },
        ],
      },
    ],
  },
  {
    key: "slice",
    owner: "merchant4",
    name: "Slice Society",
    slug: "slice-society",
    tagline: "Stone-baked pizza & pasta",
    description: "Thin-crust pizzas from a stone oven and saucy pasta bowls. Pizzas bake in 12 minutes — book a slot and they come out as you arrive.",
    cuisines: ["Pizza", "Pasta", "Italian"],
    banner: "/images/food/paneer-tikka-pizza.jpg",
    color: "#B91C1C",
    rating: 4.2,
    ratingCount: 640,
    location: "ab3",
    hours: { opens: "12:00", closes: "23:00" },
    config: { avg_prep_minutes: 18, slot_interval_minutes: 15, max_orders_per_slot: 6, max_concurrent_preparing: 4, min_order_value: 149, packaging_fee: 15, supports_delivery: true, accepts_cash: false, batch_window_minutes: 15 },
    categories: [
      {
        name: "Pizza",
        items: [
          { name: "Margherita", description: "San Marzano-style tomato, fior di latte and basil.", price: 199, img: img("margherita"), veg: true, cat: "pizza", tags: ["bestseller"], prep: 15, rating: 4.4, variants: [{ name: "Regular 8\"", price: 199, default: true }, { name: "Medium 10\"", price: 299 }], addons: [cheese] },
          { name: "Farmhouse", description: "Onion, capsicum, mushroom, tomato and sweet corn.", price: 239, img: img("farmhouse-pizza"), veg: true, cat: "pizza", prep: 16, rating: 4.3, variants: [{ name: "Regular 8\"", price: 239, default: true }, { name: "Medium 10\"", price: 349 }], addons: [cheese] },
          { name: "Paneer Tikka Pizza", description: "Tandoori paneer, onion, capsicum and mint mayo drizzle.", price: 259, img: img("paneer-tikka-pizza"), veg: true, cat: "pizza", tags: ["bestseller"], prep: 16, rating: 4.5, variants: [{ name: "Regular 8\"", price: 259, default: true }, { name: "Medium 10\"", price: 369 }], addons: [cheese] },
          { name: "Spinach & Feta", description: "Garlic spinach, feta, olives and chilli flakes.", price: 249, img: img("spinach-feta-pizza"), veg: true, cat: "pizza", tags: ["new"], prep: 16, rating: 4.2 },
          { name: "Chicken Pepperoni", description: "Chicken pepperoni, mozzarella and oregano.", price: 299, img: img("chicken-pepperoni"), veg: false, cat: "pizza", tags: ["chef_special"], prep: 16, rating: 4.6, variants: [{ name: "Regular 8\"", price: 299, default: true }, { name: "Medium 10\"", price: 419 }], addons: [cheese] },
        ],
      },
      {
        name: "Pasta & Sides",
        items: [
          { name: "Penne Arrabbiata", description: "Penne in a spicy tomato-garlic sauce with parmesan.", price: 209, img: img("penne-arrabbiata"), veg: true, cat: "pizza", tags: ["spicy"], prep: 12, rating: 4.3 },
          { name: "Prawn Aglio Olio Spaghetti", description: "Spaghetti with garlic, chilli, olive oil and sautéed prawns.", price: 289, img: img("prawn-spaghetti"), veg: false, cat: "pizza", prep: 14, rating: 4.4 },
          { name: "Loaded Nachos", description: "Corn chips with cheese sauce, salsa, sour cream and jalapeños.", price: 159, img: img("loaded-nachos"), veg: true, cat: "snacks", prep: 7, rating: 4.2 },
        ],
      },
    ],
  },
  {
    key: "brew",
    owner: "merchant",
    name: "Brew & Bites Café",
    slug: "brew-and-bites",
    tagline: "Coffee, sandwiches & desserts by the library",
    description: "Specialty-style coffee, grilled sandwiches and desserts. Pre-order between lectures and pick up at the library plaza.",
    cuisines: ["Café", "Sandwiches", "Desserts"],
    banner: "/images/banners/cafe.jpg",
    color: "#6D4C41",
    rating: 4.6,
    ratingCount: 1530,
    location: "library",
    hours: { opens: "07:30", closes: "22:00" },
    config: { avg_prep_minutes: 6, slot_interval_minutes: 5, max_orders_per_slot: 10, max_concurrent_preparing: 8, min_order_value: 0, packaging_fee: 5, supports_delivery: true, accepts_cash: true, batch_window_minutes: 10 },
    featured: true,
    categories: [
      {
        name: "Coffee & Coolers",
        items: [
          { name: "Cappuccino", description: "Double shot with velvety foam.", price: 119, img: img("cappuccino"), veg: true, cat: "beverages", tags: ["bestseller", "fast"], prep: 4, rating: 4.7, variants: [{ name: "Regular", price: 119, default: true }, { name: "Large", price: 149 }], addons: [shot, oat] },
          { name: "Café Latte", description: "Smooth espresso with steamed milk.", price: 129, img: img("cafe-latte"), veg: true, cat: "beverages", tags: ["fast"], prep: 4, rating: 4.6, variants: [{ name: "Regular", price: 129, default: true }, { name: "Large", price: 159 }], addons: [shot, oat, { name: "Hazelnut syrup", price: 30 }] },
          { name: "Iced Mocha", description: "Espresso, dark chocolate and cold milk over ice.", price: 159, img: img("iced-mocha"), veg: true, cat: "beverages", tags: ["bestseller"], prep: 4, rating: 4.7, addons: [shot, { name: "Whipped cream", price: 25 }] },
          { name: "Cold Brew", description: "18-hour cold brew, black or with a splash of milk.", price: 149, img: img("cold-brew"), veg: true, cat: "beverages", prep: 2, rating: 4.5 },
          { name: "Lemon Iced Tea", description: "House-brewed black tea with lemon and mint.", price: 99, img: img("lemon-iced-tea"), veg: true, cat: "beverages", tags: ["budget"], prep: 2, rating: 4.4 },
        ],
      },
      {
        name: "Sandwiches & Toasts",
        items: [
          { name: "Grilled Veg Sandwich", description: "Mumbai-style grilled sandwich with veggies, cheese and green chutney.", price: 109, img: img("grilled-sandwich"), veg: true, cat: "sandwiches", tags: ["budget", "bestseller"], prep: 6, rating: 4.4, addons: [cheese] },
          { name: "Classic Club Sandwich", description: "Triple-decker with chicken, egg, lettuce and tomato, with chips.", price: 179, img: img("club-sandwich"), veg: false, cat: "sandwiches", prep: 8, rating: 4.5 },
          { name: "Paneer Tikka Sub", description: "Toasted sub with paneer tikka, onions, lettuce and mint mayo.", price: 159, img: img("paneer-sub"), veg: true, cat: "sandwiches", prep: 7, rating: 4.4 },
          { name: "Egg & Avocado Toast", description: "Sourdough, smashed avocado, fried egg and chilli flakes.", price: 189, img: img("egg-toast"), veg: false, cat: "healthy", tags: ["new"], prep: 7, rating: 4.5 },
        ],
      },
      {
        name: "Desserts",
        items: [
          { name: "Walnut Brownie", description: "Fudgy dark-chocolate brownie with toasted walnuts.", price: 99, img: img("brownie"), veg: true, cat: "desserts", tags: ["bestseller"], prep: 2, rating: 4.6 },
          { name: "Brownie Sundae", description: "Warm brownie, vanilla ice cream and hot chocolate sauce.", price: 149, img: img("brownie-sundae"), veg: true, cat: "desserts", prep: 4, rating: 4.7 },
          { name: "Classic Tiramisu", description: "Espresso-soaked sponge with mascarpone cream (eggless).", price: 179, img: img("tiramisu"), veg: true, cat: "desserts", tags: ["chef_special"], prep: 2, rating: 4.6 },
          { name: "Chocolate Truffle Pastry", description: "Layers of chocolate sponge and ganache.", price: 119, img: img("truffle-pastry"), veg: true, cat: "desserts", prep: 2, rating: 4.4 },
          { name: "Glazed Donut", description: "Ring donut with sprinkles. Ask for today's flavour.", price: 79, img: img("donut"), veg: true, cat: "desserts", tags: ["budget"], prep: 1, rating: 4.2, unavailable: true },
          { name: "Pancake Stack", description: "Three fluffy pancakes with maple syrup and butter.", price: 159, img: img("pancakes"), veg: true, cat: "desserts", prep: 8, rating: 4.4 },
        ],
      },
    ],
  },
  {
    key: "green",
    owner: "merchant3",
    name: "Green Bowl Co.",
    slug: "green-bowl-co",
    tagline: "Protein bowls, salads & smoothies",
    description: "Macro-friendly bowls and fresh salads for game days and exam weeks. Calorie notes on every item.",
    cuisines: ["Healthy", "Salads", "Smoothies"],
    banner: "/images/banners/green-bowl.jpg",
    color: "#15803D",
    rating: 4.5,
    ratingCount: 410,
    location: "sports",
    hours: { opens: "08:00", closes: "21:00" },
    config: { avg_prep_minutes: 8, slot_interval_minutes: 10, max_orders_per_slot: 5, max_concurrent_preparing: 4, min_order_value: 0, packaging_fee: 10, supports_delivery: true, accepts_cash: false, batch_window_minutes: 10 },
    categories: [
      {
        name: "Bowls & Salads",
        items: [
          { name: "Grilled Chicken Protein Bowl", description: "Herbed chicken, quinoa, egg, greens and lemon dressing. ~520 kcal, 42 g protein.", price: 239, img: img("chicken-salad-bowl"), veg: false, cat: "healthy", tags: ["bestseller"], prep: 8, rating: 4.6 },
          { name: "Avocado Green Salad", description: "Avocado, spinach, pomegranate, seeds and balsamic. ~380 kcal.", price: 219, img: img("avocado-salad"), veg: true, cat: "healthy", prep: 6, rating: 4.4 },
          { name: "Chickpea Power Salad", description: "Chickpeas, cucumber, peppers, feta and mint yoghurt. ~420 kcal, 18 g protein.", price: 179, img: img("chickpea-salad"), veg: true, cat: "healthy", tags: ["budget"], prep: 6, rating: 4.5 },
          { name: "Quinoa Crunch Salad", description: "Quinoa, roasted veggies, nuts and citrus vinaigrette. ~410 kcal.", price: 199, img: img("quinoa-salad"), veg: true, cat: "healthy", prep: 6, rating: 4.3 },
          { name: "Mason Jar Salad", description: "Layered salad to go — dressing at the bottom, greens on top.", price: 169, img: img("mason-jar-salad"), veg: true, cat: "healthy", tags: ["new"], prep: 5, rating: 4.2 },
          { name: "Egg White Protein Plate", description: "Egg-white bhurji, avocado, sourdough toast and greens. ~360 kcal, 30 g protein.", price: 189, img: img("egg-protein-plate"), veg: false, cat: "healthy", prep: 8, rating: 4.4 },
        ],
      },
      {
        name: "Smoothies & Sweet",
        items: [
          { name: "Berry Blast Smoothie", description: "Mixed berries, banana and yoghurt. No added sugar.", price: 149, img: img("berry-smoothie"), veg: true, cat: "beverages", tags: ["bestseller"], prep: 4, rating: 4.6, addons: [{ name: "Whey protein scoop", price: 50 }] },
          { name: "Cold-Pressed Detox Juice", description: "Pick your blend: ABC, green or watermelon-mint.", price: 129, img: img("detox-juice"), veg: true, cat: "beverages", prep: 3, rating: 4.3, variants: [{ name: "ABC", price: 129, default: true }, { name: "Green", price: 139 }, { name: "Watermelon mint", price: 119 }] },
          { name: "Virgin Mojito", description: "Lime, mint and soda over crushed ice.", price: 99, img: img("virgin-mojito"), veg: true, cat: "beverages", tags: ["budget"], prep: 3, rating: 4.4 },
          { name: "Strawberry Panna Cotta", description: "Light vanilla panna cotta with fresh strawberry compote.", price: 139, img: img("panna-cotta"), veg: true, cat: "desserts", prep: 2, rating: 4.5 },
        ],
      },
    ],
  },
  {
    key: "night",
    owner: "merchant2",
    name: "Night Canteen",
    slug: "night-canteen",
    tagline: "Late-night Maggi, rolls & chai",
    description: "The hostel night canteen: Maggi, frankies, sandwiches and chai until 4 AM.",
    cuisines: ["Late night", "Rolls", "Snacks"],
    banner: "/images/banners/night-canteen.jpg",
    color: "#4338CA",
    rating: 4.3,
    ratingCount: 870,
    location: "hostel_a",
    hours: { opens: "20:00", closes: "04:00" },
    config: { avg_prep_minutes: 7, slot_interval_minutes: 10, max_orders_per_slot: 8, max_concurrent_preparing: 5, min_order_value: 0, packaging_fee: 5, supports_delivery: false, accepts_cash: true, batch_window_minutes: 10 },
    paused: "Restocking — back after the inventory count",
    categories: [
      {
        name: "Late-night menu",
        items: [
          { name: "Masala Maggi", description: "The 2 AM classic — extra masala, onions and chilli.", price: 49, img: img("masala-maggi"), veg: true, cat: "snacks", tags: ["budget", "bestseller"], prep: 5, rating: 4.6, variants: [{ name: "Classic", price: 49, default: true }, { name: "Cheese", price: 69 }, { name: "Egg", price: 69 }] },
          { name: "Veg Frankie", description: "Spiced potato and veg roll in a soft roti with tangy sauces.", price: 79, img: img("veg-frankie"), veg: true, cat: "snacks", prep: 6, rating: 4.3, addons: [cheese] },
          { name: "Bombay Veg Sandwich", description: "Cold sandwich with cucumber, tomato, potato and green chutney.", price: 59, img: img("veg-sandwich"), veg: true, cat: "sandwiches", tags: ["budget"], prep: 4, rating: 4.1 },
          { name: "Cutting Chai", description: "Half-glass kadak chai.", price: 15, img: img("masala-chai"), veg: true, cat: "beverages", tags: ["budget", "fast"], prep: 2, rating: 4.7 },
          { name: "Peri Peri Fries", description: "Crispy fries with peri peri seasoning.", price: 79, img: img("peri-peri-fries"), veg: true, cat: "snacks", prep: 6, rating: 4.3 },
          { name: "Oreo Sundae", description: "Vanilla soft-serve, Oreo crumble and chocolate sauce.", price: 89, img: img("oreo-sundae"), veg: true, cat: "desserts", prep: 3, rating: 4.4 },
          { name: "Samosa (2 pcs)", description: "Hot samosas with chutney.", price: 35, img: img("samosa"), veg: true, cat: "snacks", tags: ["budget"], prep: 3, rating: 4.2 },
          { name: "Cold Coffee", description: "Thick blended cold coffee.", price: 69, img: img("iced-mocha"), veg: true, cat: "beverages", prep: 4, rating: 4.4 },
        ],
      },
    ],
  },
];

/** A merchant application awaiting admin approval (with its draft outlet and menu). */
export const PENDING_APPLICATION = {
  owner: "chaat",
  business_name: "Sharma Ji Chaat Corner",
  contact_name: "Rakesh Sharma",
  phone: "+91 98110 45672",
  business_category: "Street food & chaat",
  proposed_location: "Near Academic Block 1, kiosk 3",
  operating_hours: "Mon–Sat, 11:00–20:00",
  fulfilment_methods: ["pickup"],
  outlet: {
    name: "Sharma Ji Chaat Corner",
    slug: "sharma-ji-chaat-corner",
    tagline: "Golgappe, aloo tikki & dahi bhalla",
    description: "Old Delhi-style chaat made to order.",
    cuisines: ["Chaat", "Street food"],
    banner: "/images/food/papdi-chaat.jpg",
    color: "#D97706",
    location: "ab1",
    items: [
      { name: "Papdi Chaat", description: "Crisp papdi, potatoes, yoghurt and chutneys.", price: 59, img: img("papdi-chaat"), veg: true, cat: "snacks" as FoodCategory, prep: 4 },
      { name: "Samosa Chaat", description: "Crushed samosa with chole, yoghurt and chutneys.", price: 69, img: img("samosa"), veg: true, cat: "snacks" as FoodCategory, prep: 4 },
      { name: "Pav Bhaji", description: "Buttery bhaji with two pav.", price: 89, img: img("pav-bhaji"), veg: true, cat: "snacks" as FoodCategory, prep: 7 },
    ],
  },
};

export const OTHER_APPLICATIONS = [
  { owner: "waffle" as const, business_name: "The Waffle Lab", contact_name: "Meera Joshi", phone: "+91 98731 22019", business_category: "Desserts", proposed_location: "OAT lawns kiosk", operating_hours: "Daily, 12:00–22:00", fulfilment_methods: ["pickup", "delivery"], status: "pending" as const },
  { owner: "juice" as const, business_name: "Juice Junction", contact_name: "Farhan Ali", phone: "+91 99104 77823", business_category: "Beverages", proposed_location: "Main Gate", operating_hours: "Daily, 08:00–20:00", fulfilment_methods: ["pickup"], status: "rejected" as const, rejection_reason: "Location outside the approved food-vendor zones. Invited to re-apply for a food court counter." },
];

/** Demo people. Every account is fictional. */
export const PEOPLE = {
  student: { email: "student@grabbit.demo", full_name: "Aarav Mehta", role: "student", student_id: "2K23/CO/118", phone: "+91 98100 11823" },
  admin: { email: "admin@grabbit.demo", full_name: "Kavya Iyer", role: "admin", phone: "+91 98100 55001" },
  merchant: { email: "merchant@grabbit.demo", full_name: "Harpreet Singh", role: "merchant", phone: "+91 98100 22001" },
  merchant2: { email: "dakshin@grabbit.demo", full_name: "Lakshmi Narayanan", role: "merchant", phone: "+91 98100 22002" },
  merchant3: { email: "wok@grabbit.demo", full_name: "Tenzin Dorje", role: "merchant", phone: "+91 98100 22003" },
  merchant4: { email: "stack@grabbit.demo", full_name: "Rohit Bansal", role: "merchant", phone: "+91 98100 22004" },
  chaat: { email: "chaat@grabbit.demo", full_name: "Rakesh Sharma", role: "merchant", phone: "+91 98110 45672" },
  waffle: { email: "waffle@grabbit.demo", full_name: "Meera Joshi", role: "merchant", phone: "+91 98731 22019" },
  juice: { email: "juice@grabbit.demo", full_name: "Farhan Ali", role: "merchant", phone: "+91 99104 77823" },
  delivery: { email: "delivery@grabbit.demo", full_name: "Rahul Yadav", role: "delivery_partner", phone: "+91 98100 33001", vehicle: "bicycle" },
  delivery2: { email: "vikram.d@grabbit.demo", full_name: "Vikram Chauhan", role: "delivery_partner", phone: "+91 98100 33002", vehicle: "ev_scooter" },
  delivery3: { email: "neha.d@grabbit.demo", full_name: "Neha Rawat", role: "delivery_partner", phone: "+91 98100 33003", vehicle: "bicycle" },
  delivery4: { email: "arjun.d@grabbit.demo", full_name: "Arjun Thakur", role: "delivery_partner", phone: "+91 98100 33004", vehicle: "on_foot" },
} as const;

export const EXTRA_STUDENTS = [
  ["Isha Kapoor", "2K22/EC/045"],
  ["Rohan Verma", "2K24/ME/203"],
  ["Priya Nair", "2K23/IT/077"],
  ["Kabir Singh", "2K21/CE/019"],
  ["Ananya Gupta", "2K24/SE/151"],
  ["Dev Malhotra", "2K22/MC/088"],
  ["Sneha Reddy", "2K23/EE/132"],
  ["Aditya Rao", "2K24/CO/066"],
  ["Zoya Khan", "2K22/BT/029"],
  ["Yash Agarwal", "2K23/EP/101"],
  ["Tanvi Bhat", "2K24/EN/012"],
  ["Nikhil Saini", "2K21/AE/057"],
] as const;
