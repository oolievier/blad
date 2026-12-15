type P = { size?: number; className?: string };
const S = ({ children, size = 20, className }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{children}</svg>
);

export const Leaf = (p: P) => <S {...p}><path d="M11 20A7 7 0 0 1 9.8 6.1C12.5 3.4 18 3 21 3c0 3-.4 8.5-3.1 11.2A7 7 0 0 1 11 20Z" /><path d="M4 21c2-5 5-8 10-10" /></S>;
export const Book = (p: P) => <S {...p}><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" /></S>;
export const Upload = (p: P) => <S {...p}><path d="M12 16V4m0 0-4 4m4-4 4 4" /><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" /></S>;
export const Search = (p: P) => <S {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></S>;
export const Lock = (p: P) => <S {...p}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></S>;
export const Globe = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18" /></S>;
export const Share = (p: P) => <S {...p}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.6 6.8-4m-6.8 7 6.8 4" /></S>;
export const Trash = (p: P) => <S {...p}><path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14" /></S>;
export const Download = (p: P) => <S {...p}><path d="M12 4v12m0 0-4-4m4 4 4-4" /><path d="M4 20h16" /></S>;
export const Close = (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>;
export const ChevronLeft = (p: P) => <S {...p}><path d="m15 18-6-6 6-6" /></S>;
export const ChevronRight = (p: P) => <S {...p}><path d="m9 18 6-6-6-6" /></S>;
export const Minus = (p: P) => <S {...p}><path d="M5 12h14" /></S>;
export const Plus = (p: P) => <S {...p}><path d="M12 5v14M5 12h14" /></S>;
export const Menu = (p: P) => <S {...p}><path d="M4 7h16M4 12h16M4 17h16" /></S>;
export const Check = (p: P) => <S {...p}><path d="m5 12 4 4L19 6" /></S>;
export const Link = (p: P) => <S {...p}><path d="M10 13a5 5 0 0 0 7.5.5l2-2A5 5 0 0 0 12.5 4l-1 1" /><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2A5 5 0 0 0 11.5 20l1-1" /></S>;
