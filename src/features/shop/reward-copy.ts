import type { AreaId } from "../../../shared/shop-rules";

const en = {
  award: (exp: number, bolts: number) => `+${exp} EXP · +${bolts} Bolts`,
  reversal: (exp: number, bolts: number) => `−${exp} EXP · −${bolts} Bolts`,
  levelUp: (level: number) => `Level ${level}!`,
  newStock: "New things are in the store.",
  opened: {
    front_desk: "The Front desk is open.",
    street: "The street is yours.",
    arcade: "The arcade cabinet is here.",
    workbench: "The Workbench is open.",
    parts_room: "The Parts room is open.",
    sidewalk: "The sidewalk is yours.",
    wall_spots: "Each bay has a wall spot.",
    shop_sign: "Your shop sign is up.",
    window_display: "The window display is open.",
    ladder: "A ladder is up on the brick wall.",
    rooftop: "The Rooftop is open.",
    rooftop_rail: "The rooftop rail is open.",
    rooftop_arcade: "The rooftop arcade corner is open.",
    rooftop_seating: "The rooftop seating corner is open.",
    rooftop_display: "A second rooftop display spot is open.",
    next_door: "The unit next door is your showroom.",
  } satisfies Record<AreaId, string>,
  seeShop: "See your shop",
  statusUndone: "Status undone",
};

const th: typeof en = {
  award: (exp, bolts) => `+${exp} EXP · +${bolts} โบลต์`,
  reversal: (exp, bolts) => `−${exp} EXP · −${bolts} โบลต์`,
  levelUp: level => `เลเวล ${level}!`,
  newStock: "ร้านค้ามีของใหม่แล้ว",
  opened: {
    front_desk: "เคาน์เตอร์หน้าร้านเปิดแล้ว",
    street: "หน้าร้านเป็นของคุณแล้ว",
    arcade: "ตู้เกมมาถึงแล้ว",
    workbench: "โต๊ะช่างเปิดแล้ว",
    parts_room: "ห้องอะไหล่เปิดแล้ว",
    sidewalk: "ทางเท้าเป็นของคุณแล้ว",
    wall_spots: "ผนังแต่ละห้องมีที่วางของเพิ่มแล้ว",
    shop_sign: "ป้ายร้านขึ้นแล้ว",
    window_display: "ตู้โชว์ที่ประตูกระจกเปิดแล้ว",
    ladder: "มีบันไดขึ้นผนังอิฐแล้ว",
    rooftop: "ดาดฟ้าเปิดแล้ว",
    rooftop_rail: "ราวบนดาดฟ้าเปิดแล้ว",
    rooftop_arcade: "มุมเกมบนดาดฟ้าเปิดแล้ว",
    rooftop_seating: "มุมนั่งเล่นบนดาดฟ้าเปิดแล้ว",
    rooftop_display: "ที่โชว์ของบนดาดฟ้าจุดที่สองเปิดแล้ว",
    next_door: "ห้องข้างๆ เป็นโชว์รูมของคุณแล้ว",
  },
  seeShop: "ดูร้านของคุณ",
  statusUndone: "เลิกทำสถานะแล้ว",
};

/** Words for the reward line on the status confirmation. */
export const rewardCopy = { en, th };
export type RewardCopy = typeof en;
