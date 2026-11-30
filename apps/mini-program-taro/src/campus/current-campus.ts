import Taro from "@tarojs/taro";
const KEY = "tongxin.selected-campus.v1",
  uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
export function selectedCampus(): string | undefined {
  const value: unknown = Taro.getStorageSync(KEY);
  return typeof value === "string" && uuid.test(value) ? value : undefined;
}
export function setSelectedCampus(value: string) {
  if (!uuid.test(value)) throw new Error("校区编号不正确。");
  Taro.setStorageSync(KEY, value);
}
export function clearSelectedCampus() {
  Taro.removeStorageSync(KEY);
}
