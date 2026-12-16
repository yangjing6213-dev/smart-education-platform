// Index identifies the action: pickup and escort deliberately share one recording.
export const dayClips = [
  { icon: "school", label: "放学接送", src: "/assets/campus-escort.mp4" },
  { icon: "book", label: "课堂辅导", src: "/assets/campus-class.mp4" },
  { icon: "meal", label: "营养用餐", src: "/assets/campus-meal.mp4" },
  { icon: "sun", label: "护送上学", src: "/assets/campus-escort.mp4" },
] as const;

const dayReel = [
  { label: "培优训练", src: "/assets/campus-enrich.mp4" },
  { label: "趣味小课堂", src: "/assets/campus-fun.mp4" },
  { label: "书写作业", src: "/assets/campus-writing.mp4" },
] as const;

export const initialPlayback = { selected: null as number | null, position: 0, attempt: 0, errors: 0 };
type Playback = typeof initialPlayback;

export function currentClip(state: Playback) {
  const automatic = state.selected === null;
  return {
    clip: state.selected === null ? dayReel[state.position]! : dayClips[state.selected]!,
    automatic,
    failed: state.errors >= (automatic ? dayReel.length : 1),
  };
}

export function playClip(selected: number | null) {
  return (current: Playback) => ({ ...initialPlayback, selected, attempt: current.attempt + 1 });
}

// A late media event must not interrupt a newer pick. Stop after a full round of failures.
export function finishClip(playing: Playback, error = false) {
  return (current: Playback) => {
    if (current !== playing || (current.selected !== null && !error)) return current;
    return {
      ...current,
      attempt: current.attempt + 1,
      position: (current.position + 1) % dayReel.length,
      errors: error ? current.errors + 1 : 0,
    };
  };
}

export type DayMoment = {
  time: string;
  label: string;
  icon: "pencil" | "school" | "book" | "meal" | "clock" | "sun";
  detail?: string;
  highlight?: boolean;
};

type DayPeriod = {
  name: string;
  photo: "noon" | "supper" | "sunset";
  alt: string;
  moments: DayMoment[];
  evening?: boolean;
};

export const eveningNote = "19:10 后不定期开设手工、折纸、游戏、练字等";
export const dayPeriods: DayPeriod[] = [
  {
    name: "午间托管",
    photo: "noon",
    alt: "午间的数学练习，两位小伙伴用积木认识图形",
    moments: [
      { time: "10:30", label: "教师到岗备课", icon: "pencil" },
      { time: "11:10–11:30", label: "校门口接学", icon: "school" },
      { time: "11:50–12:00", label: "餐前练习", icon: "book", detail: "朗读、听写、小游戏、培优、基础巩固、数学计算、数学练习等" },
      { time: "12:00–12:20", label: "午餐", icon: "meal" },
      { time: "12:20–12:25", label: "课前五分钟", icon: "clock" },
      { time: "12:25–13:30", label: "书写作业、课外阅读", icon: "pencil" },
      { time: "13:30–13:45", label: "送学", icon: "school" },
    ],
  },
  {
    name: "低年级晚托",
    photo: "supper",
    alt: "同芯小伙伴一起用餐",
    evening: true,
    moments: [
      { time: "16:30", label: "回校", icon: "school" },
      { time: "16:44–16:50", label: "餐前准备", icon: "clock" },
      { time: "16:50–17:15", label: "晚餐", icon: "meal", highlight: true },
      { time: "17:15–19:30", label: "学习时光", icon: "book", detail: "书写作业、培优训练、课外阅读" },
      { time: "19:30 后", label: "家长接学", icon: "sun" },
    ],
  },
  {
    name: "高年级晚托",
    photo: "sunset",
    alt: "傍晚的学园里，两位小伙伴在窗前阅读",
    evening: true,
    moments: [
      { time: "16:30–17:30", label: "接学", icon: "school" },
      { time: "17:45–17:55", label: "餐前练习", icon: "pencil" },
      { time: "17:55–18:15", label: "晚餐", icon: "meal" },
      { time: "18:15–20:00", label: "书写作业、课外阅读", icon: "book", highlight: true },
    ],
  },
];
