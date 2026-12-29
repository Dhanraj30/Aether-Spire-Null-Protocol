/** Inline 32 x 32 line icons, all drawn for this game. */
const s = (d: string, x = '') => `<svg viewBox="0 0 32 32" ${x}>${d}</svg>`;
export const ICON = {
  // Folded compass needle inside a broken orbit: the climber's mark.
  emblem: `<svg viewBox="0 0 84 84"><path d="M42 3 81 42 42 81 3 42Z" fill="rgba(8,38,54,.86)" stroke-width="2"/><path d="M42 10 74 42 42 74 10 42Z" stroke="#ffce7a" stroke-width="1" opacity=".85"/><circle cx="42" cy="42" r="19" stroke-dasharray="46 14" stroke-width="1.6"/><path d="M42 18 49 42 42 66 35 42Z" fill="#bff8ff" stroke="none"/><path d="M42 18 49 42 42 42Z M42 66 35 42 42 42Z" fill="#2f9db6" stroke="none"/><path d="M25 42h7M52 42h7" stroke="#ffce7a"/></svg>`,
  partner: s('<path d="M16 2 30 16 16 30 2 16Z" fill="rgba(60,34,14,.85)"/><path d="M16 8c5 3 6 8 0 16-6-8-5-13 0-16Z" fill="#ffd9a0" stroke="none"/>'),
  switch: s('<path d="M5 12c4-7 14-8 20-2M27 20c-4 7-14 8-20 2"/><path d="m26 4-.6 6.6L19 10M6 28l.6-6.6L13 22"/><path d="m13 16 3-3 3 3-3 3Z" fill="currentColor"/>'),
  heal: s('<path d="M13 4h6M14 4v7l-6 11c-1 4 1 6 4 6h8c3 0 5-2 4-6l-6-11V4"/><path d="M16 17v7M12.500 20.500h7"/>'),
  burst: s('<circle cx="16" cy="16" r="5"/><path d="M16 2v5M16 25v5M2 16h5M25 16h5M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/><circle cx="16" cy="16" r="1.500" fill="currentColor"/>'),
  bag: s('<path d="M6 13h20l-2 15H8ZM11 13c0-10 10-10 10 0M12 19h8"/>'), skill: s('<path d="M6 26 24 8l3-3-1 5L9 28ZM6 20l6 6"/><path d="M5 9l5-4M4 14l3-2"/>'),
  map: s('<path d="M16 3v26M10 29V20h12v9M12 20v-7h8v7M14 13V8h4v5M5 29h22"/>'), party: s('<circle cx="11" cy="11" r="4"/><circle cx="22" cy="13" r="3"/><path d="M4 26c0-10 14-10 14 0M20 20c5-1 8 2 8 6"/>'),
  gear: s('<path d="M5 9h22M5 16h22M5 23h22"/><circle cx="11" cy="9" r="2.500" fill="#0b2c3c"/><circle cx="21" cy="16" r="2.500" fill="#0b2c3c"/><circle cx="14" cy="23" r="2.500" fill="#0b2c3c"/>'),
  mic: s('<path d="M16 4c-3 0-4 2-4 4v7c0 5 8 5 8 0V8c0-2-1-4-4-4ZM7 15c0 11 18 11 18 0M16 23v5"/>'), blade: s('<path d="M7 25 24 8l3-3-1 5L9 27ZM5 19l8 8"/>'), item: s('<path d="M16 4 26 12 16 28 6 12Z M6 12h20M16 4l-4 8 4 16 4-16Z"/>'),
  warp: s('<path d="M16 3l4 9-4 4-4-4ZM16 29l-3-8 3-3 3 3Z" fill="rgba(160,205,255,.55)"/><ellipse cx="16" cy="16.500" rx="12" ry="4" transform="rotate(-18 16 16.500)"/><path class="crk" d="M10 5l5 7-3 5 6 4-2 7" stroke-width="2.200"/>'), sprout: s('<path d="M16 3l4 9-4 15-4-15ZM12 26 5 13l6 4M20 26l7-13-6 4M9 28h14"/>'),
  chev: s('<path d="M22 4 8 16l14 12M29 8l-9 8 9 8"/>'), lock: s('<path d="M8 15h16v12H8ZM11 15c0-12 10-12 10 0"/>'),
  basic: s('<path d="M7 20c6-2 12-5 18-10"/>'), slash: s('<path d="M6 26 26 6"/><path d="m19 6h7v7"/>'), zed: s('<path d="M7 7h18L7 25h18"/><circle cx="7" cy="7" r="1.500" fill="currentColor"/>'),
  heavy: s('<path d="M16 3v17M9 14l7 8 7-8"/><path d="M5 28h22"/>'),
  circle: s('<path d="M16 5a11 11 0 1 1-7 3"/><circle cx="16" cy="5" r="1.500" fill="currentColor"/>'), cross: s('<path class="a" d="M6 6 26 26"/><path class="v" d="M26 6 6 26"/>'),
} as const;
