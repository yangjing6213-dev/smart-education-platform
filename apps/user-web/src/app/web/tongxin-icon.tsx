const marks = {
  user: <><circle cx="32" cy="19" r="14"/><path d="M7 52Q8 36 32 36T57 52Q58 58 52 58H12Q6 58 7 52Z"/></>,
  users: <><circle cx="24" cy="20" r="13"/><circle cx="47" cy="22" r="10"/><path d="M3 55Q3 36 24 36Q44 36 44 55ZM41 37Q60 32 62 52H48Q47 42 41 37Z"/></>,
  bell: <><path d="M11 29Q11 12 26 10Q32 -3 38 10Q53 12 53 29L60 44Q61 48 55 48H9Q3 48 4 44ZM22 52H42Q32 69 22 52Z"/></>,
  message: <><path fillRule="evenodd" d="M5 16Q5 7 14 7H50Q59 7 59 16V40Q59 49 50 49H30L12 59V49Q5 47 5 40ZM16 19V24H48V19ZM16 31V36H37V31Z"/></>,
  calendar: <><path fillRule="evenodd" d="M5 17Q5 10 13 10H15V7Q15 1 22 4V10H42V7Q42 1 49 4V10H51Q59 10 59 17V51Q59 59 51 59H13Q5 59 5 51ZM12 18V22H52V18ZM27 41L20 34L16 39L28 50L47 31L42 27Z"/></>,
  clock: <><path fillRule="evenodd" d="M32 4A28 28 0 1 0 32.01 4ZM29 14V34L44 43L47 37L35 30V14Z"/></>,
  file: <><path fillRule="evenodd" d="M10 8Q10 3 16 3H38L54 19V54Q54 60 48 60H16Q10 60 10 54ZM36 8V22H50ZM19 30V35H45V30ZM19 42V47H39V42Z"/></>,
  check: <><path d="M3 34L11 26L25 40L53 12L61 20L25 56Z"/></>,
  home: <><g fill="currentColor"><path fillRule="evenodd" d="M5 26L28 6Q32 2 36 6L59 26Q65 32 57 34H53V53Q53 58 48 58H16Q11 58 11 53V34H7Q0 33 5 26ZM32 30C23 20 10 34 32 47C54 34 41 20 32 30Z"/></g></>,
  school: <><g fill="currentColor"><path fillRule="evenodd" d="M11 8Q32 2 53 8Q57 10 57 17V46Q57 50 52 51V55Q52 59 48 59H44Q40 59 40 55V51H24V55Q24 59 20 59H16Q12 59 12 55V51Q7 50 7 46V17Q7 10 11 8ZM25 10a2 2 0 0 0 0 4h14a2 2 0 0 0 0-4ZM17 18q-3 0-3 3v9q0 3 3 3h30q3 0 3-3v-9q0-3-3-3ZM18 38a4 4 0 1 0 .01 0ZM46 38a4 4 0 1 0 .01 0Z"/><rect x="1" y="21" width="5" height="12" rx="2"/><rect x="58" y="21" width="5" height="12" rx="2"/></g></>,
  food: <><g fill="currentColor"><path fillRule="evenodd" d="M32 21C51 11 63 26 55 44Q47 63 37 58Q32 56 27 58Q15 63 8 42C1 23 16 11 32 21ZM21 25Q12 27 13 36Q13 41 18 39Q19 31 24 30Q26 26 21 25Z"/><path d="M31 16Q31 0 50 3Q47 19 31 16ZM28 18Q18 12 19 6Q29 7 28 18Z"/></g></>,
  book: <><g fill="currentColor"><path d="M29 15Q22 8 7 9Q3 9 3 13V46Q3 49 7 49Q21 48 29 55ZM35 15Q42 8 57 9Q61 9 61 13V46Q61 49 57 49Q43 48 35 55Z"/></g></>,
  bag: <><path fillRule="evenodd" d="M8 18H20V14a12 12 0 0 1 24 0v4h12l4 39H4Zm18 0h12v-4a6 6 0 0 0-12 0Z"/></>,
  list: <><path d="M6 10h9v9H6zm15 1h37v7H21zM6 28h9v9H6zm15 1h37v7H21zM6 46h9v9H6zm15 1h37v7H21z"/></>,
  leaf: <><path d="M7 48C1 9 38 20 57 4Q63 57 16 55L45 25Z"/></>,
  heart: <><path d="M32 58 9 36C-9 18 14-5 32 13 50-5 73 18 55 36Z"/></>,
  pickup: <><g fill="currentColor"><path fillRule="evenodd" d="M11 8Q32 2 53 8Q57 10 57 17V46Q57 50 52 51V55Q52 59 48 59H44Q40 59 40 55V51H24V55Q24 59 20 59H16Q12 59 12 55V51Q7 50 7 46V17Q7 10 11 8ZM25 10a2 2 0 0 0 0 4h14a2 2 0 0 0 0-4ZM17 18q-3 0-3 3v9q0 3 3 3h30q3 0 3-3v-9q0-3-3-3ZM18 38a4 4 0 1 0 .01 0ZM46 38a4 4 0 1 0 .01 0Z"/><rect x="1" y="21" width="5" height="12" rx="2"/><rect x="58" y="21" width="5" height="12" rx="2"/></g></>,
  search: <><path fillRule="evenodd" d="M40 47a23 23 0 1 1 7-7l14 14-7 7ZM26 12a14 14 0 1 0 .01 28A14 14 0 0 0 26 12Z"/></>,
  sun: <><circle cx="32" cy="32" r="17"/><path d="M29 2h6v9h-6zm0 51h6v9h-6zM2 29h9v6H2zm51 0h9v6h-9zM8 13l5-5 7 7-5 5zm36 36 5-5 7 7-5 5zm0-34 7-7 5 5-7 7zM8 51l7-7 5 5-7 7z"/></>,
  star: <><path d="m32 3 9 19 21 3-15 14 3 22-18-11-18 11 3-22L2 25l21-3Z"/></>,
  edit: <><path d="M8 40 39 9l16 16-31 31-20 4Zm36-36a6 6 0 0 1 8 0l8 8a6 6 0 0 1 0 8l-1 1L43 5Z"/></>,
  settings: <><path fillRule="evenodd" d="M26 3h12l2 7 7 4 8-1 6 11-6 6v5l6 6-6 10-8-1-7 4-2 7H26l-2-7-7-4-8 1-6-10 6-6v-5l-6-6 6-11 8 1 7-4Zm6 18a11 11 0 1 0 .01 22A11 11 0 0 0 32 21Z"/></>,
  chart: <><path d="M6 32h13v25H6zM26 7h13v50H26zm20 13h13v37H46z"/></>,
  info: <><path fillRule="evenodd" d="M32 4a28 28 0 1 0 .01 56A28 28 0 0 0 32 4ZM28 14h8v8h-8zm0 14h8v22h-8z"/></>,
} as const;

export type TongxinIconName = keyof typeof marks;

export function TongxinIcon({ name, size = 20, className }: {
  readonly name: TongxinIconName;
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg viewBox="0 0 64 64" fill="currentColor" width={size} height={size}
      className={className} aria-hidden="true" focusable="false">
      {marks[name]}
    </svg>
  );
}
