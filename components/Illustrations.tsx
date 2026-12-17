/**
 * Empty-state illustrations, drawn in the Nvoice palette: navy, blue, orange
 * on a soft blue backdrop. Pure inline SVG, so they cost no extra requests.
 */
const NAVY = "#012F64";
const DEEP = "#012751";
const BLUE = "#0173DE";
const SKY = "#CFE3F9";
const MIST = "#EAF3FD";
const ORANGE = "#FF8904";
const GREY = "#9FACBE";

export type ArtName =
  | "invoice" | "bill" | "customer" | "vendor" | "payment" | "inventory"
  | "reminder" | "report" | "search" | "done" | "ledger" | "locked" | "generic";

function Backdrop() {
  return (
    <>
      <ellipse cx="100" cy="124" rx="62" ry="7" fill={SKY} opacity=".7" />
      <circle cx="100" cy="66" r="52" fill={MIST} />
      <circle cx="46" cy="34" r="4" fill={SKY} />
      <circle cx="160" cy="98" r="5" fill={SKY} />
      <path d="M158 30l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill={ORANGE} />
    </>
  );
}

function Doc({ x = 70, y = 28, w = 60, h = 78, rot = 0 }: { x?: number; y?: number; w?: number; h?: number; rot?: number }) {
  return (
    <g transform={`rotate(${rot} ${x + w / 2} ${y + h / 2})`}>
      <rect x={x} y={y} width={w} height={h} rx="7" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <path d={`M${x + w - 16} ${y}h9a7 7 0 0 1 7 7v9z`} fill={ORANGE} />
      <rect x={x + 10} y={y + 20} width={w - 32} height="5" rx="2.5" fill={GREY} />
      <rect x={x + 10} y={y + 33} width={w - 20} height="5" rx="2.5" fill={GREY} />
      <rect x={x + 10} y={y + 46} width={w - 28} height="5" rx="2.5" fill={GREY} />
    </g>
  );
}

const ART: Record<ArtName, React.ReactNode> = {
  generic: (
    <>
      <Backdrop />
      <Doc />
      <circle cx="132" cy="96" r="14" fill={BLUE} />
      <path d="M126 96l4.5 4.5L139 92" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  invoice: (
    <>
      <Backdrop />
      <Doc />
      <rect x="82" y="84" width="22" height="9" rx="4.5" fill={NAVY} />
      <circle cx="136" cy="94" r="16" fill={BLUE} />
      <text x="136" y="101" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">₹</text>
    </>
  ),
  bill: (
    <>
      <Backdrop />
      <Doc x={58} y={34} rot={-8} />
      <Doc x={82} y={26} />
      <rect x="140" y="82" width="26" height="16" rx="4" fill={ORANGE} />
      <circle cx="146" cy="90" r="2.5" fill="#fff" />
    </>
  ),
  customer: (
    <>
      <Backdrop />
      <circle cx="100" cy="52" r="18" fill={NAVY} />
      <path d="M62 112c0-22 17-36 38-36s38 14 38 36z" fill={NAVY} />
      <path d="M100 76l-9 14 9 22 9-22z" fill="#fff" />
      <path d="M100 76l-9 14h18z" fill={BLUE} />
      <circle cx="138" cy="48" r="13" fill={ORANGE} />
      <path d="M138 42v12M132 48h12" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </>
  ),
  vendor: (
    <>
      <Backdrop />
      <rect x="56" y="58" width="88" height="52" rx="4" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <path d="M52 58l8-22h80l8 22z" fill={NAVY} />
      <path d="M68 36l-4 22M84 36l-2 22M100 36v22M116 36l2 22M132 36l4 22" stroke="#fff" strokeWidth="3" opacity=".9" />
      <rect x="68" y="72" width="26" height="22" rx="3" fill={SKY} />
      <rect x="106" y="72" width="26" height="38" rx="3" fill={BLUE} />
      <circle cx="126" cy="92" r="2" fill="#fff" />
    </>
  ),
  payment: (
    <>
      <Backdrop />
      <rect x="52" y="48" width="92" height="56" rx="8" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <rect x="52" y="60" width="92" height="12" fill={NAVY} />
      <rect x="62" y="84" width="34" height="6" rx="3" fill={GREY} />
      <circle cx="140" cy="98" r="17" fill={ORANGE} />
      <text x="140" y="105" textAnchor="middle" fontSize="20" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">₹</text>
    </>
  ),
  inventory: (
    <>
      <Backdrop />
      <rect x="54" y="70" width="44" height="38" rx="3" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <rect x="102" y="70" width="44" height="38" rx="3" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <rect x="78" y="34" width="44" height="38" rx="3" fill={BLUE} stroke={NAVY} strokeWidth="3" />
      <path d="M54 82h44M102 82h44M78 46h44" stroke={NAVY} strokeWidth="3" />
      <rect x="68" y="76" width="16" height="6" rx="3" fill={ORANGE} />
    </>
  ),
  reminder: (
    <>
      <Backdrop />
      <path d="M100 34c-18 0-30 14-30 32v14l-8 12h76l-8-12V66c0-18-12-32-30-32z" fill={NAVY} />
      <circle cx="100" cy="30" r="5" fill={NAVY} />
      <path d="M90 100a10 10 0 0 0 20 0z" fill={BLUE} />
      <circle cx="128" cy="44" r="11" fill={ORANGE} />
      <rect x="126.5" y="38" width="3" height="8" rx="1.5" fill="#fff" />
      <circle cx="128" cy="50" r="1.8" fill="#fff" />
    </>
  ),
  report: (
    <>
      <Backdrop />
      <rect x="54" y="32" width="92" height="76" rx="7" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <rect x="66" y="74" width="14" height="24" rx="2" fill={SKY} />
      <rect x="86" y="58" width="14" height="40" rx="2" fill={BLUE} />
      <rect x="106" y="66" width="14" height="32" rx="2" fill={NAVY} />
      <rect x="126" y="46" width="10" height="52" rx="2" fill={ORANGE} />
    </>
  ),
  search: (
    <>
      <Backdrop />
      <Doc x={62} y={30} w={54} h={72} />
      <circle cx="128" cy="86" r="18" fill="#fff" fillOpacity=".7" stroke={BLUE} strokeWidth="6" />
      <path d="M141 99l16 16" stroke={NAVY} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  done: (
    <>
      <Backdrop />
      <circle cx="100" cy="68" r="34" fill={BLUE} />
      <circle cx="100" cy="68" r="34" fill="none" stroke={NAVY} strokeWidth="3" />
      <path d="M84 69l11 11 21-23" stroke="#fff" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </>
  ),
  ledger: (
    <>
      <Backdrop />
      <path d="M52 40h46v70H52z" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <path d="M102 40h46v70h-46z" fill="#fff" stroke={NAVY} strokeWidth="3" />
      <path d="M98 40v70M102 40v70" stroke={NAVY} strokeWidth="3" />
      <path d="M62 56h26M62 68h26M62 80h18M112 56h26M112 68h26M112 80h18" stroke={GREY} strokeWidth="4" strokeLinecap="round" />
      <rect x="120" y="32" width="12" height="24" rx="2" fill={ORANGE} />
    </>
  ),
  locked: (
    <>
      <Backdrop />
      <path d="M80 62V52a20 20 0 0 1 40 0v10" fill="none" stroke={NAVY} strokeWidth="8" strokeLinecap="round" />
      <rect x="66" y="62" width="68" height="48" rx="8" fill={BLUE} stroke={NAVY} strokeWidth="3" />
      <circle cx="100" cy="82" r="6" fill="#fff" />
      <rect x="97.5" y="84" width="5" height="12" rx="2.5" fill="#fff" />
    </>
  ),
};

/** Picks the most fitting illustration from the words on the empty state. */
export function artFor(text: string): ArtName {
  const t = text.toLowerCase();
  if (/permission|only for|not allowed/.test(t)) return "locked";
  if (/no matches|search|check the spelling/.test(t)) return "search";
  if (/is clear|settled|all caught up/.test(t)) return "done";
  if (/ledger|activity|movement|history/.test(t)) return "ledger";
  if (/reminder/.test(t)) return "reminder";
  if (/report/.test(t)) return "report";
  if (/inventory|product|stock/.test(t)) return "inventory";
  if (/payment|receipt|voucher/.test(t)) return "payment";
  if (/vendor/.test(t)) return "vendor";
  if (/customer|business/.test(t)) return "customer";
  if (/bill/.test(t)) return "bill";
  if (/invoice|sale/.test(t)) return "invoice";
  return "generic";
}

export function Illustration({ name, className = "" }: { name: ArtName; className?: string }) {
  return (
    <svg viewBox="0 0 200 140" role="img" aria-hidden="true" className={className}>
      {ART[name]}
    </svg>
  );
}
