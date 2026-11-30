import { useI18n, type Language } from "@/lib/i18n";
import { CATALOGUE } from "../../../shared/shop-rules";
import type { AreaState, CharacterPreset, MapArea } from "./shop-view";

const count = (n: number) => n.toLocaleString("en-US");

/** Shop copy. Item and gift names come from shared/shop-rules.ts in English. */
const en = {
  title: "Your shop",
  shop: "Shop",
  // Level chip
  // The chip's accessible name is its visible text ("Shop" / "Lv N") followed by these details.
  chipClosed: ". Your shop hasn't opened yet. It opens with your first Ticket.",
  chipOpen: (level: number, exp: number, next: number | null) => next === null
    ? `. ${count(exp)} EXP. Open your shop.`
    : `. ${count(exp)} of ${count(next)} EXP to level ${level + 1}. Open your shop.`,
  somethingNew: " Something new is waiting.",
  levelShort: (level: number) => `Lv ${level}`,
  // Top bar
  closed: "Not open",
  expOf: (exp: number, next: number | null) => next === null ? `${count(exp)} EXP` : `${count(exp)} / ${count(next)} EXP`,
  expBar: "EXP to the next level",
  bolts: (n: number) => `${count(n)} Bolts`,
  owed: (n: number) => `You owe ${count(n)} Bolts. Your next rewards pay it off.`,
  tokens: (n: number) => n === 1 ? "1 token" : `${count(n)} tokens`,
  character: "Character",
  // Closed shop
  closedHeading: "Your shop hasn't opened yet",
  closedBody: "It opens the first time you create a Ticket or a Ticket is assigned to you. Then you earn EXP and Bolts when a Ticket assigned to you is Resolved. A Ticket you create and resolve yourself earns nothing.",
  createTicket: "Create a Ticket",
  goToTickets: "Go to Tickets",
  private: "Only you can see your shop. Customers never see it.",
  // Map and list
  scene: "Shop map. Use the arrow keys to move between areas.",
  art: "Pixel-art repair shop at dusk with three bays side by side, a flat roof above and a lamp post on the street.",
  helper: "Your shop grows with your Resolved Tickets. It never changes a Ticket.",
  areasHeading: "Areas",
  areas: {
    street: "Lamp Post Supply", arcade: "Arcade cabinet", front_desk: "Front desk", workbench: "Workbench",
    parts_room: "Parts room", sidewalk: "Sidewalk", rooftop: "Rooftop",
  } satisfies Record<MapArea, string>,
  open: "Open",
  things: (n: number) => n === 1 ? "1 thing" : `${n} things`,
  opensFirstTicket: "Opens with your first Ticket",
  opensAt: (level: number) => `Opens at level ${level}`,
  expToGo: (n: number) => `${count(n)} EXP to go`,
  tiers: { 1: "The cart", 2: "The van", 3: "The truck" } as Record<1 | 2 | 3, string>,
  storeTags: { 1: "Supply cart", 2: "Supply van", 3: "Supply truck" } as Record<1 | 2 | 3, string>,
  arcadeTag: "Arcade · later",
  plateFirst: "First Ticket",
  plateFirstNote: "created or assigned",
  plateLevel: (level: number) => `Lv ${level}`,
  // Room detail
  openedBy: (date: string, ref: string | null) => ref ? `Opened ${date} by Ticket ${ref}.` : `Opened ${date}.`,
  lockedFirst: "Opens the first time you create a Ticket or a Ticket is assigned to you.",
  lockedLevel: (level: number, exp: number, tickets: number) =>
    `Opens at level ${level}. You need ${count(exp)} more EXP, about ${tickets} Resolved ${tickets === 1 ? "Ticket" : "Tickets"}.`,
  areaNotes: {
    street: "Bolts buy things for your shop here.",
    arcade: "The first game isn't here yet. Arcade items dress up the cabinet until then.",
    sidewalk: "Three spots for things outside.",
    rooftop: "Hatch open, wooden deck, string lights and five spots.",
  } as Partial<Record<MapArea, string>>,
  gift: (gift: string) => `Gift: ${gift}`,
  thingsHere: "Things here",
  waiting: "Waiting for you",
  nothingYet: "Nothing goes here yet.",
  owned: "Owned",
  isOut: "Out",
  // Character picker
  pickerTitle: "Pick your shopkeeper",
  look: "Look",
  skin: "Skin tone",
  presets: { ponytail: "Ponytail", messy: "Messy hair", bob: "Short bob", curls: "Cap and curls" } satisfies Record<CharacterPreset, string>,
  skins: ["Light", "Medium", "Deep"],
  thisIsMe: "This is me",
  pickerNote: "You can change this any time. It's free.",
  saveFailed: "Couldn't save. Try again.",
  // Level-up banner
  levelHeading: (level: number) => `Level ${level}`,
  frontDeskOpened: (ref: string | null) => ref ? `Ticket ${ref} opened your Front desk.` : "Your Front desk is open.",
  levelLines: {
    1: "Lamp Post Supply parked its cart under the lamp post.",
    2: "The Workbench is open.",
    3: "The Parts room is open.",
    4: "The sidewalk is yours. Three spots for things outside.",
    5: "Lamp Post Supply got a van with 8 new things.",
    6: "Each bay has a wall spot.",
    7: "You can name your shop on a sign.",
    8: "The window display is open.",
    9: "A ladder to the roof is bolted on.",
    10: "The Rooftop is open.",
    11: "The rooftop rail is yours.",
    12: "The rooftop arcade corner is open.",
    13: "The rooftop seating corner is open.",
    14: "A second rooftop display spot is open.",
    15: "The unit next door is yours.",
  } as Record<number, string>,
  nice: "Nice",
  skipAll: "Skip all",
  momentCount: (index: number, total: number) => `${index} of ${total}`,
  unavailable: "The shop needs a named staff account.",
  itemName: (itemId: string) => itemNames.get(itemId) ?? itemId,
  giftName: (gift: string) => gift,
};

const itemNames = new Map(CATALOGUE.map(item => [item.itemId, item.name]));

const thItems: Record<string, string> = {
  "potted-fern": "ต้นเฟิร์นในกระถาง", "card-terminal": "เครื่องชำระเงิน", "work-apron": "ผ้ากันเปื้อนช่าง",
  "product-display-board": "บอร์ดโชว์สินค้า", "parts-bins": "กล่องใส่อะไหล่", "pegboard-tool-set": "ชุดเครื่องมือบนเพกบอร์ด",
  "shop-cat": "แมวประจำร้าน", "cabinet-paint-sunset": "สีตู้เกม: Sunset", "led-counter-strip": "ไฟ LED หน้าเคาน์เตอร์",
  "red-hoodie": "เสื้อฮู้ดสีแดง", "laptop-with-check": "แล็ปท็อปพร้อมเครื่องหมายถูก", "overalls": "ชุดเอี๊ยม",
  "diagnostic-station": "สถานีตรวจเช็ก", "steel-drawer-cabinets": "ตู้ลิ้นชักเหล็ก", "mali-front-desk-clerk": "มะลิ พนักงานหน้าร้าน",
  "marquee-light": "ป้ายไฟตู้เกม", "baseball-cap": "หมวกแก๊ป", "rooftop-planters": "กระบะต้นไม้บนดาดฟ้า",
  "gaming-pc-tower": "เคสคอมเกมมิ่ง", "deck-lights-and-bench": "ไฟดาดฟ้าและม้านั่ง", "neon-shop-sign": "ป้ายนีออนร้าน",
  "telescope": "กล้องโทรทรรศน์", "ton-bench-technician": "ต้น ช่างประจำโต๊ะ", "high-score-board": "กระดานคะแนนสูงสุด",
};
const thGifts: Record<string, string> = {
  "OPEN sign in the door": "ป้าย OPEN ที่ประตู", "Desk lamp": "โคมไฟตั้งโต๊ะ", "Stack of storage boxes": "กองกล่องเก็บของ",
  "Chalk sign with your name": "ป้ายชอล์กชื่อคุณ", "Awning in four colours": "กันสาดสี่สี", "Wall clock": "นาฬิกาแขวน",
  "Shop sign": "ป้ายร้าน", "String lights on the awning": "ไฟประดับที่กันสาด", "Ladder": "บันได",
  "Roof deck and lights": "พื้นไม้และไฟบนดาดฟ้า", "Rooftop chair": "เก้าอี้บนดาดฟ้า", "Water tank paint": "สีถังน้ำ",
  "Pigeons": "นกพิราบ", "Satellite dish": "จานดาวเทียม", "Lit shopfront sign": "ป้ายหน้าร้านมีไฟ",
};

const th: typeof en = {
  title: "ร้านของคุณ",
  shop: "ร้าน",
  chipClosed: " ร้านของคุณยังไม่เปิด จะเปิดเมื่อมี Ticket แรก",
  chipOpen: (level, exp, next) => next === null
    ? ` มี ${count(exp)} EXP เปิดร้านของคุณ`
    : ` มี ${count(exp)} จาก ${count(next)} EXP สู่เลเวล ${level + 1} เปิดร้านของคุณ`,
  somethingNew: " มีของใหม่",
  levelShort: level => `Lv ${level}`,
  closed: "ยังไม่เปิด",
  expOf: en.expOf,
  expBar: "EXP สู่เลเวลถัดไป",
  bolts: n => `${count(n)} Bolts`,
  owed: n => `คุณติดค้าง ${count(n)} Bolts รางวัลครั้งถัดไปจะหักชดเชยให้`,
  tokens: n => `${count(n)} โทเค็น`,
  character: "ตัวละคร",
  closedHeading: "ร้านของคุณยังไม่เปิด",
  closedBody: "ร้านจะเปิดครั้งแรกเมื่อคุณสร้าง Ticket หรือมี Ticket มอบหมายให้คุณ จากนั้นคุณจะได้ EXP และ Bolts เมื่อ Ticket ที่มอบหมายให้คุณแก้ไขแล้ว Ticket ที่คุณสร้างและแก้ไขเองจะไม่ได้รางวัล",
  createTicket: "สร้าง Ticket",
  goToTickets: "ไปที่ Ticket",
  private: "มีเพียงคุณที่เห็นร้านของคุณ ลูกค้าไม่เห็นร้านนี้",
  scene: "แผนที่ร้าน ใช้ปุ่มลูกศรเพื่อเลื่อนระหว่างพื้นที่",
  art: "ภาพพิกเซลร้านซ่อมยามเย็น มีสามห้องเรียงกัน หลังคาเรียบด้านบน และเสาไฟริมถนน",
  helper: "ร้านของคุณเติบโตตาม Ticket ที่แก้ไขแล้ว และไม่เปลี่ยนแปลง Ticket ใดๆ",
  areasHeading: "พื้นที่",
  areas: {
    street: "Lamp Post Supply", arcade: "ตู้เกม", front_desk: "หน้าร้าน", workbench: "โต๊ะช่าง",
    parts_room: "ห้องอะไหล่", sidewalk: "ทางเท้า", rooftop: "ดาดฟ้า",
  },
  open: "เปิดแล้ว",
  things: n => `${n} ชิ้น`,
  opensFirstTicket: "เปิดเมื่อมี Ticket แรก",
  opensAt: level => `เปิดที่เลเวล ${level}`,
  expToGo: n => `อีก ${count(n)} EXP`,
  tiers: { 1: "รถเข็น", 2: "รถตู้", 3: "รถบรรทุก" },
  storeTags: { 1: "รถเข็นขายของ", 2: "รถตู้ขายของ", 3: "รถบรรทุกขายของ" },
  arcadeTag: "ตู้เกม · เร็วๆ นี้",
  plateFirst: "Ticket แรก",
  plateFirstNote: "สร้างหรือได้รับมอบหมาย",
  plateLevel: level => `Lv ${level}`,
  openedBy: (date, ref) => ref ? `เปิดเมื่อ ${date} จาก Ticket ${ref}` : `เปิดเมื่อ ${date}`,
  lockedFirst: "เปิดครั้งแรกเมื่อคุณสร้าง Ticket หรือมี Ticket มอบหมายให้คุณ",
  lockedLevel: (level, exp, tickets) => `เปิดที่เลเวล ${level} ต้องการอีก ${count(exp)} EXP หรือประมาณ ${tickets} Ticket ที่แก้ไขแล้ว`,
  areaNotes: {
    street: "ใช้ Bolts ซื้อของแต่งร้านได้ที่นี่",
    arcade: "เกมแรกยังมาไม่ถึง ระหว่างนี้ของในหมวดตู้เกมใช้ตกแต่งตู้ได้",
    sidewalk: "สามจุดสำหรับวางของนอกร้าน",
    rooftop: "เปิดฝาหลังคา พื้นไม้ ไฟประดับ และห้าจุดวางของ",
  },
  gift: gift => `ของขวัญ: ${gift}`,
  thingsHere: "ของในพื้นที่นี้",
  waiting: "รอคุณอยู่",
  nothingYet: "ยังไม่มีของสำหรับพื้นที่นี้",
  owned: "มีแล้ว",
  isOut: "วางอยู่",
  pickerTitle: "เลือกเจ้าของร้านของคุณ",
  look: "รูปลักษณ์",
  skin: "สีผิว",
  presets: { ponytail: "ผมหางม้า", messy: "ผมยุ่ง", bob: "ผมบ็อบสั้น", curls: "หมวกและผมหยิก" },
  skins: ["อ่อน", "กลาง", "เข้ม"],
  thisIsMe: "นี่แหละฉัน",
  pickerNote: "เปลี่ยนได้ทุกเมื่อ ไม่มีค่าใช้จ่าย",
  saveFailed: "บันทึกไม่สำเร็จ ลองอีกครั้ง",
  levelHeading: level => `เลเวล ${level}`,
  frontDeskOpened: ref => ref ? `Ticket ${ref} เปิดหน้าร้านของคุณแล้ว` : "หน้าร้านของคุณเปิดแล้ว",
  levelLines: {
    1: "Lamp Post Supply จอดรถเข็นไว้ใต้เสาไฟแล้ว",
    2: "โต๊ะช่างเปิดแล้ว",
    3: "ห้องอะไหล่เปิดแล้ว",
    4: "ทางเท้าเป็นของคุณแล้ว มีสามจุดสำหรับวางของนอกร้าน",
    5: "Lamp Post Supply มาพร้อมรถตู้และของใหม่ 8 ชิ้น",
    6: "ทุกห้องมีจุดแขวนผนังแล้ว",
    7: "ตั้งชื่อร้านบนป้ายได้แล้ว",
    8: "ตู้โชว์หน้าร้านเปิดแล้ว",
    9: "มีบันไดขึ้นดาดฟ้าแล้ว",
    10: "ดาดฟ้าเปิดแล้ว",
    11: "ราวบนดาดฟ้าเป็นของคุณแล้ว",
    12: "มุมตู้เกมบนดาดฟ้าเปิดแล้ว",
    13: "มุมนั่งเล่นบนดาดฟ้าเปิดแล้ว",
    14: "จุดโชว์ที่สองบนดาดฟ้าเปิดแล้ว",
    15: "ห้องข้างๆ เป็นของคุณแล้ว",
  },
  nice: "เยี่ยม",
  skipAll: "ข้ามทั้งหมด",
  momentCount: (index, total) => `${index} จาก ${total}`,
  unavailable: "ร้านนี้ใช้ได้กับบัญชีเจ้าหน้าที่ที่มีชื่อเท่านั้น",
  itemName: itemId => thItems[itemId] ?? en.itemName(itemId),
  giftName: gift => thGifts[gift] ?? gift,
};

export type ShopCopy = typeof en;

export function shopCopy(language: Language): ShopCopy {
  return language === "th" ? th : en;
}

/** Day and short month, for "Opened 3 Dec". */
export function shortDate(language: Language, at: number) {
  return new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" }).format(at);
}

export function useShopCopy() {
  const { language } = useI18n();
  return { copy: shopCopy(language), language };
}

/** One status line per area, shared by the scene buttons, the list and room detail. */
export function areaStatus(copy: ShopCopy, state: AreaState, tier: 1 | 2 | 3) {
  if (!state.open) {
    if (state.opensAt <= 1) return copy.opensFirstTicket;
    return state.expToGo > 0 ? `${copy.opensAt(state.opensAt)} · ${copy.expToGo(state.expToGo)}` : copy.opensAt(state.opensAt);
  }
  if (state.area === "street") return copy.tiers[tier];
  return state.things ? `${copy.open} · ${copy.things(state.things)}` : copy.open;
}
