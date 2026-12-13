import React from "react";

type P = { className?: string };
const base = "w-5 h-5";

function Svg({ children, className, viewBox = "0 0 24 24" }: P & { children: React.ReactNode; viewBox?: string }) {
  return (
    <svg
      className={className ?? base}
      viewBox={viewBox}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const IconDashboard = (p: P) => (
  <Svg {...p}><rect x="3" y="3" width="7" height="8" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="11" width="7" height="10" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></Svg>
);
export const IconInvoice = (p: P) => (
  <Svg {...p}><path d="M6 2.5h9l4 4V21a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 21V3a.5.5 0 0 1 .5-.5Z" /><path d="M14.5 2.5V7H19" /><path d="M9 12h6M9 16h4" /></Svg>
);
export const IconBill = (p: P) => (
  <Svg {...p}><path d="M5 3.5h14v17l-3-1.5-2 1.5-2-1.5-2 1.5-2-1.5L5 20.5Z" /><path d="M9 8h6M9 12h6" /></Svg>
);
export const IconUsers = (p: P) => (
  <Svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.1 2.7-5.5 6-5.5s6 2.4 6 5.5" /><path d="M16 11.3a3 3 0 1 0-1-5.8" /><path d="M17.5 20c0-2.3-.9-3.9-2.3-4.9" /></Svg>
);
export const IconTruck = (p: P) => (
  <Svg {...p}><path d="M2 6.5h11v9H2z" /><path d="M13 9.5h4l3 3v3h-7z" /><circle cx="6" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></Svg>
);
export const IconWallet = (p: P) => (
  <Svg {...p}><rect x="2.5" y="5.5" width="19" height="13" rx="2.5" /><path d="M2.5 10h19" /><circle cx="17" cy="14.5" r="1.1" fill="currentColor" stroke="none" /></Svg>
);
export const IconBell = (p: P) => (
  <Svg {...p}><path d="M6 9a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5h-15S6 13 6 9Z" /><path d="M10 18a2 2 0 0 0 4 0" /></Svg>
);
export const IconReport = (p: P) => (
  <Svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M8 16v-4M12 16V8M16 16v-6" /></Svg>
);
export const IconSearch = (p: P) => (
  <Svg {...p}><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></Svg>
);
export const IconSettings = (p: P) => (
  <Svg {...p}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a1.9 1.9 0 1 1-3.8 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1A1.6 1.6 0 0 0 3 15a1.9 1.9 0 0 1 0-3.8h.2A1.6 1.6 0 0 0 4.4 8.5l-.1-.1a1.9 1.9 0 1 1 2.7-2.7l.1.1A1.6 1.6 0 0 0 9.9 4.7V4.4a1.9 1.9 0 1 1 3.8 0v.2a1.6 1.6 0 0 0 2.7 1.2l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0 1.2 2.7h.3a1.9 1.9 0 0 1 0 3.8h-.3a1.6 1.6 0 0 0-1.9 1.2Z" /></Svg>
);
export const IconPlus = (p: P) => (<Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>);
export const IconChevron = (p: P) => (<Svg {...p}><path d="M9 6l6 6-6 6" /></Svg>);
export const IconChevronDown = (p: P) => (<Svg {...p}><path d="M6 9l6 6 6-6" /></Svg>);
export const IconArrowLeft = (p: P) => (<Svg {...p}><path d="M15 6l-6 6 6 6" /></Svg>);
export const IconClose = (p: P) => (<Svg {...p}><path d="M6 6l12 12M18 6L6 18" /></Svg>);
export const IconMenu = (p: P) => (<Svg {...p}><path d="M4 7h16M4 12h16M4 17h16" /></Svg>);
export const IconDownload = (p: P) => (
  <Svg {...p}><path d="M12 3v12" /><path d="M7.5 10.5L12 15l4.5-4.5" /><path d="M4 20h16" /></Svg>
);
export const IconPrint = (p: P) => (
  <Svg {...p}><path d="M7 9V3.5h10V9" /><rect x="3.5" y="9" width="17" height="7" rx="1.5" /><path d="M7 14h10v6.5H7z" /></Svg>
);
export const IconWhatsApp = (p: P) => (
  <svg className={p.className ?? base} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12.04 2c-5.5 0-9.96 4.46-9.96 9.96 0 1.76.46 3.42 1.27 4.86L2 22l5.3-1.38a9.9 9.9 0 0 0 4.74 1.2c5.5 0 9.96-4.46 9.96-9.96S17.54 2 12.04 2Zm0 18.02c-1.5 0-2.9-.4-4.12-1.1l-.3-.17-3.12.81.83-3.05-.19-.31a8.04 8.04 0 0 1-1.23-4.24c0-4.44 3.62-8.06 8.06-8.06s8.05 3.62 8.05 8.06c0 4.44-3.61 8.06-8.05 8.06Zm4.44-6.03c-.24-.12-1.44-.71-1.66-.79-.22-.08-.39-.12-.55.12-.16.24-.63.79-.77.95-.14.16-.28.18-.52.06-.24-.12-1.02-.38-1.94-1.2-.72-.64-1.2-1.43-1.34-1.67-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.54-1.3-.74-1.78-.19-.46-.39-.4-.54-.4h-.46c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2 0 1.18.86 2.32.98 2.48.12.16 1.7 2.6 4.12 3.64.58.25 1.03.4 1.38.51.58.19 1.11.16 1.53.1.46-.07 1.42-.58 1.62-1.14.2-.56.2-1.04.14-1.14-.06-.1-.22-.16-.46-.28Z" />
  </svg>
);
export const IconClock = (p: P) => (<Svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></Svg>);
export const IconWarning = (p: P) => (
  <Svg {...p}><path d="M12 3.8 2.8 20h18.4L12 3.8Z" /><path d="M12 10v4.5" /><circle cx="12" cy="17.3" r=".9" fill="currentColor" stroke="none" /></Svg>
);
export const IconCheck = (p: P) => (<Svg {...p}><path d="M5 12.5 10 17.5 19.5 7" /></Svg>);
export const IconEdit = (p: P) => (
  <Svg {...p}><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="M14.5 5.5 18.5 9.5" /></Svg>
);
export const IconLogout = (p: P) => (
  <Svg {...p}><path d="M14 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h8" /><path d="M17 8.5 20.5 12 17 15.5" /><path d="M10.5 12h10" /></Svg>
);
export const IconTrend = (p: P) => (
  <Svg {...p}><path d="M3 17l5.5-6 4 3.5L21 6" /><path d="M21 11V6h-5" /></Svg>
);
export const IconLedger = (p: P) => (
  <Svg {...p}><rect x="4" y="3.5" width="16" height="17" rx="2" /><path d="M8 3.5v17" /><path d="M11.5 9h5M11.5 13h5" /></Svg>
);
export const IconAttach = (p: P) => (
  <Svg {...p}><path d="M20 12.5 12.6 20a4.6 4.6 0 0 1-6.5-6.5l7.6-7.6a3 3 0 0 1 4.3 4.3l-7.6 7.6a1.5 1.5 0 0 1-2.1-2.1l6.8-6.8" /></Svg>
);

export const IconEye = (p: P) => (
  <Svg {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></Svg>
);
export const IconEyeOff = (p: P) => (
  <Svg {...p}><path d="M4 4l16 16" /><path d="M10.6 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.8M6.5 7.2A16 16 0 0 0 2.5 12S6 18.5 12 18.5c1.4 0 2.6-.3 3.7-.8" /><path d="M9.9 9.9a2.8 2.8 0 0 0 4 4" /></Svg>
);

export const IconShare = (p: P) => (
  <Svg {...p}><circle cx="6" cy="12" r="2.4" /><circle cx="17.5" cy="6" r="2.4" /><circle cx="17.5" cy="18" r="2.4" /><path d="M8.2 10.9l7.1-3.7M8.2 13.1l7.1 3.7" /></Svg>
);
export const IconBox = (p: P) => (
  <Svg {...p}><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z" /><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" /></Svg>
);
export const IconCamera = (p: P) => (
  <Svg {...p}><path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" /><circle cx="12" cy="13" r="3.4" /></Svg>
);
export const IconShield = (p: P) => (
  <Svg {...p}><path d="M12 3 5 6v5.5c0 4.2 2.8 7.4 7 9.5 4.2-2.1 7-5.3 7-9.5V6l-7-3Z" /><path d="M9 12l2.2 2.2L15.5 10" /></Svg>
);
