import {useEffect,type PropsWithChildren} from "react";
import Taro from "@tarojs/taro";
import {loadBrandFont} from "./brand-font";
import "./app.css";

export default function App({ children }: PropsWithChildren) {
  useEffect(()=>{void loadBrandFont(options=>{void Promise.resolve(Taro.loadFontFace(options)).catch(()=>options.fail());});},[]);
  return children;
}
