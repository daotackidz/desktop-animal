import { bovine } from "./buffalo.ts";

// Bò sữa: dùng chung khung xương với trâu; thân trắng đốm accent, mõm hồng, sừng nhỏ, đeo chuông.
const cow = bovine({
  kind: "cow",
  name: "Bò",
  defaultColors: { body: "#f3efe6", accent: "#4a3b33" },
  bigHorns: false,
  horn: "w",
  hornTip: "w",
  muzzle: "p",
  tuft: "a",
  spots: true,
  bell: true,
  chevron: false,
});
export default cow;
