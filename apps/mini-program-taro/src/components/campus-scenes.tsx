import { Image, Swiper, SwiperItem, View } from "@tarojs/components";
import { useDidHide, useDidShow } from "@tarojs/taro";
import { useEffect, useState } from "react";
import "./campus-scenes.css";

const origin = __TARO_PUBLIC_ASSET_ORIGIN__.replace(/\/$/, "");
const photos = [
  { src: origin + "/assets/tongxin/campus-hall.jpg?v=37b", alt: "同芯学园走廊的餐食展示墙与阅读角" },
  { src: origin + "/assets/tongxin/campus-reception.jpg?v=37b", alt: "同芯学园前台与图书陈列区" },
];

export function CampusScenes() {
  const [visible, setVisible] = useState(true);
  const [current, setCurrent] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string[]>([]);
  useDidHide(() => setVisible(false));
  useDidShow(() => setVisible(true));
  useEffect(() => {
    if (!visible || !failed.length) return;
    const retry = setTimeout(() => setFailed([]), 15000);
    return () => clearTimeout(retry);
  }, [visible, failed]);

  function unavailable(src: string) {
    setLoaded(list => list.filter(item => item !== src));
    setFailed(list => list.includes(src) ? list : [...list, src]);
    setCurrent(0);
  }

  const slides = photos.filter(photo => !failed.includes(photo.src));
  if (!slides.length) return null;
  return (
    <View className="mini-campus-frame">
      <View className="mini-campus-ratio">
        <Swiper key={slides.length} className="mini-campus-window"
          ariaLabel={`学园实景，第${current + 1}张，共${slides.length}张`}
          autoplay={visible && slides.length > 1}
          circular={slides.length > 1}
          interval={4000} duration={400}
          indicatorDots={slides.length > 1}
          indicatorColor="rgba(255,255,255,.85)" indicatorActiveColor="#70ad39"
          onChange={({ detail }) => setCurrent(detail.current)}>
          {slides.map(({ src, alt }, index) => (
            <SwiperItem key={src}>
              <Image className={`mini-campus-scene${loaded.includes(src) ? " is-loaded" : ""}${index === current ? " is-current" : ""}`}
                src={src} mode="aspectFit" ariaLabel={alt}
                onLoad={({ detail }) => {
                  if (Number(detail.width) > 0 && Number(detail.height) > 0) {
                    setLoaded(list => list.includes(src) ? list : [...list, src]);
                  } else unavailable(src);
                }}
                onError={() => unavailable(src)} />
            </SwiperItem>
          ))}
        </Swiper>
      </View>
    </View>
  );
}
