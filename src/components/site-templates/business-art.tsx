import type { SiteTemplate } from "@/lib/site-templates/types";

// Original poster illustrations. Use the sample's inks, with fixed paper and deep
// shadow tones for legibility on both light and dark themes. No external media.
const ink = "#142130";
const shade = "#080e1b";
const paper = "#fff5db";
const gold = "#ffb256";
const accent = "var(--t-accent)";
const paint = "var(--t-primary)";

function Terrace({ clinic = false }: { clinic?: boolean }) {
  return (
    <>
      <path fill={ink} opacity=".24" d="M0 285h70v-70h60v60h80v-32h80v42h158v-42h58v-66h45v40h112v300H0Z" />
      <path fill={paper} d="M70 442V246l323-118 157 65v249Z" />
      <path fill={ink} d="M393 128l157 65v249H393Z" />
      <path fill={paint} d="M120 260l237-78v260H120Z" />
      <path fill={shade} d="M146 269l185-59v232H146Z" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          transform={`translate(${i * 36} ${i * -11})`}
          fill={i % 2 ? accent : paper}
          opacity=".6"
          d="M155 275l28-9v90h-28Z"
        />
      ))}
      <path fill={paper} d="M36 364l418-59 138 46v27l-138-36-418 47Z" />
      <path fill={ink} d="M59 386l392-44 116 29v84H59Z" />
      <path fill={shade} d="M451 342l116 29v85H451Z" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <path
          key={i}
          transform={`translate(${i * 44} ${i * -4})`}
          fill={i % 3 === 1 ? gold : paper}
          opacity=".89"
          d="M84 395l38-4v73H84Z"
        />
      ))}
      {clinic ? (
        <path fill={paper} d="M453 195h24v27h26v25h-26v27h-24v-27h-26v-25h26Z" />
      ) : (
        <g stroke={gold} strokeWidth="4">
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} d={`M${416 + i * 12} ${174 + i * 5}v125`} />
          ))}
        </g>
      )}
      <path fill={shade} d="M0 449h640v60H0Z" />
      <path fill={paper} opacity=".55" d="M215 458h151l111 42H79Z" />
      {[65, 568, 604].map((x, i) => (
        <g key={x} transform={`translate(${x} 452) scale(${i === 1 ? 0.65 : 1})`}>
          <path d="M-3 0l4-172L6 0Z" fill={shade} />
          <path d="M0 -230C-51 -92 -58 -24 0 -26C48 -28 39 -133 0 -230Z" fill={ink} />
          <path d="M0 -230Q-11 -162 0 -26Q79 -31 0 -230Z" fill={shade} />
        </g>
      ))}
    </>
  );
}

function Cafe() {
  return (
    <g transform="rotate(-13 320 245)">
      <ellipse cx="346" cy="301" rx="211" ry="173" fill={ink} opacity=".25" />
      <circle cx="309" cy="246" r="172" fill={paper} />
      <circle cx="309" cy="246" r="148" stroke={gold} strokeWidth="2" fill="none" />
      <ellipse fill={ink} opacity=".18" cx="320" cy="264" rx="130" ry="126" />
      <path d="M402 219h54q41 0 41 28t-41 26h-54" stroke={paper} fill="none" strokeWidth="22" />
      <circle cx="309" cy="246" r="116" fill="#612d1b" stroke="white" strokeWidth="12" />
      <circle cx="309" cy="246" r="103" fill="#bb632b" stroke="#e79850" strokeWidth="8" />
      <g transform="rotate(35 309 246)" fill={paper}>
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            transform={`translate(309 ${301 - 27 * i}) scale(${1 - i * 0.17})`}
            d="M0 12Q-90 0 -76 -52Q-68 -68 -55 -35Q-46 -16 0 0Q46 -16 55 -35Q68 -68 76 -52Q90 0 0 12Z"
          />
        ))}
        <path d="M309 210c-48-39-12-54 0-32 15-22 48-7 0 32l3 112h-6Z" />
      </g>
      {[
        [91, 285],
        [110, 340],
        [501, 145],
        [540, 176],
        [515, 375],
      ].map(([x, y], i) => (
        <g key={x} transform={`translate(${x} ${y}) rotate(${i * 65})`}>
          <ellipse rx="14" ry="23" fill="#431c14" />
          <path d="M-4 -20C12 -2 -8 2 3 20" fill="none" stroke="#c67d43" strokeWidth="3" />
        </g>
      ))}
    </g>
  );
}

function Platter() {
  return (
    <g transform="rotate(-16 320 250)">
      <ellipse cx="354" cy="287" rx="196" ry="181" fill={shade} opacity=".22" />
      <circle cx="320" cy="250" r="183" fill={paper} stroke={ink} strokeWidth="4" />
      <circle cx="320" cy="250" r="153" fill="#fdc667" stroke="#bc5929" strokeWidth="7" />
      <circle cx="320" cy="250" r="133" fill="#ce481e" stroke="#ffdd8c" strokeWidth="10" />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 30} 320 250)`}>
          <circle cx="320" cy="144" r="19" fill={i % 2 ? gold : paper} />
          <path fill={i % 3 ? "#284d33" : "#80a43f"} d="M347 155Q313 203 364 191Q387 164 347 155" />
          <circle cx="333" cy="192" r="9" stroke={ink} strokeWidth="6" fill="none" />
          {i % 2 === 1 && <path stroke="#ffd698" strokeWidth="2" d="M320 250V96" />}
        </g>
      ))}
      <path fill={paper} d="M320 212q63 22 23 66t-58-8 35-58" />
      <path fill="#244c35" d="M320 249q-57 6-47-40 39-10 47 40 48-43 52-4-24 33-52 4" />
      <path
        d="M92 113v96m-17-96v72q0 35 17 34t17-34v-72M92 214v158M553 128q-37 16-27 107h27v137"
        fill="none"
        stroke={paper}
        strokeWidth="9"
        strokeLinecap="round"
      />
    </g>
  );
}

function Strength() {
  return (
    <g transform="rotate(-27 320 250)">
      <path fill={ink} opacity=".32" d="M48 368h525l115 80H160Z" />
      <path d="M52 224h536v52H52Z" fill={shade} />
      <path d="M52 227h536v19H52Z" fill={paper} />
      {Array.from({ length: 16 }, (_, i) => (
        <path key={i} stroke={ink} strokeWidth="5" d={`M${252 + i * 10} 227l-12 19`} />
      ))}
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(640 0) scale(-1 1)" : ""}>
          {[
            [79, 74],
            [121, 109],
            [173, 143],
          ].map(([x, r]) => (
            <g key={x}>
              <rect x={x} y={250 - r} width="57" height={2 * r} fill={ink} rx="15" />
              <rect x={x + 9} y={250 - r + 6} width="41" height={2 * r - 10} rx="12" fill={shade} />
              <path d={`M${x + 4} 195v-${r - 69}q4-11 14-11h23`} stroke={paper} opacity=".6" fill="none" strokeWidth="4" />
              <path d={`M${x + 16} ${250 - r + 10}v${r * 2 - 20}`} stroke={paint} strokeWidth="5" />
            </g>
          ))}
        </g>
      ))}
    </g>
  );
}

function Mountains() {
  return (
    <>
      <path fill={paper} d="M0 315L190 122l90 90L420 60l220 236v204H0Z" />
      <path fill={accent} d="M0 315l145-148-22 67 61-40 27 49 35-4 110-106-21 53 83-68 12 46 55 9-5-46 160 169v204H0Z" />
      <path fill={ink} opacity=".7" d="M0 310l184-116-82 120 101-30 215-166-98 182 98-75 222 71v204H0Z" />
      <path fill={paper} opacity=".65" d="M0 323h640v181H0Z" />
      <path fill={ink} d="M0 280q126 37 263 121L0 446Zm640 14L417 409 640 390Z" />
      <path fill={shade} d="M-8 386l256 70 400-98v160H-8Z" />
      {Array.from({ length: 21 }, (_, i) => (
        <path
          key={i}
          transform={`translate(${i * 34} ${470 - Math.abs(i - 9) * 7}) scale(${0.29 + ((i * 17) % 7) * 0.11})`}
          fill={shade}
          d="M0-180l-30 98h13l-26 52h25L-53 9H53L18-30h25L17-82h13Z"
        />
      ))}
    </>
  );
}

function Bloom({ bottles = false }: { bottles?: boolean }) {
  return (
    <>
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 30} 320 252)`}>
          <path fill={i % 2 ? paper : gold} opacity=".85" d="M320 250Q176 117 320 33Q464 117 320 250Z" />
          <path d="M320 213Q253 160 320 56Q412 126 320 213Z" fill={paint} opacity=".44" />
          <path d="M320 230V81" stroke={ink} strokeWidth="2" opacity=".5" />
        </g>
      ))}
      <circle cx="320" cy="252" r="80" fill={ink} stroke={gold} strokeWidth="6" />
      <circle cx="320" cy="252" r="59" fill={gold} stroke={paper} strokeWidth="3" />
      {bottles && (
        <>
          <ellipse cx="320" cy="428" rx="165" ry="19" opacity=".3" />
          {(
            [
              [194, 175, ink],
              [299, 225, paper],
              [387, 132, paint],
            ] as const
          ).map(([x, h, color]) => (
            <g key={x} transform={`translate(${x} 425)`}>
              <rect x="20" y={-Number(h) - 41} width="52" height="52" rx="4" fill={shade} />
              <rect y={-Number(h)} width="92" height={h} rx="16" fill={color} />
              <rect x="11" y={-Number(h) + 30} width="70" height="86" fill={gold} />
              <circle cx="46" cy={-Number(h) + 66} r="17" fill={ink} />
              <path d={`M25 ${-Number(h) + 100}h42`} stroke={ink} strokeWidth="4" />
            </g>
          ))}
        </>
      )}
    </>
  );
}

function Camera() {
  return (
    <g transform="rotate(-11 320 250)">
      <path fill={shade} d="M131 156h94l30-50h116l38 50h80q33 0 33 33v160q0 29-30 29H131q-26 0-26-26V182q0-26 26-26Z" />
      <rect x="105" y="175" width="417" height="39" fill={paper} />
      <rect x="409" y="120" width="75" height="29" rx="6" fill={ink} />
      <circle cx="165" cy="252" r="15" fill={paint} />
      <circle cx="316" cy="266" r="137" fill={ink} stroke={gold} strokeWidth="6" />
      <circle cx="316" cy="266" r="108" fill={shade} stroke={paper} strokeWidth="2" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${i * 45} 316 266)`}
          d="M316 170Q360 170 380 194L316 223 269 244Z"
          fill={i % 2 ? accent : paint}
        />
      ))}
      <circle cx="293" cy="245" r="16" fill="white" opacity=".65" />
    </g>
  );
}

function Books() {
  return (
    <g transform="rotate(-9 320 250)">
      {[ink, paint, shade, accent, ink].map((c, i) => (
        <g key={i} transform={`translate(${116 + ((i * 41) % 72)} ${379 - i * 67})`}>
          <path d="M335-27H0Q-41 0 0 27H335" fill={paper} stroke={c} strokeWidth="12" strokeLinejoin="round" />
          {[0, 1, 2].map((j) => (
            <path key={j} stroke={ink} opacity=".35" strokeWidth="2" d={`M11 ${j * 9 - 8}h315`} />
          ))}
          {i % 2 === 0 && <path d="M253 4h24v60l-12-9-12 9Z" fill={gold} />}
        </g>
      ))}
    </g>
  );
}

function Road() {
  return (
    <g>
      <path d="M0 378h640v122H0z" fill={ink} />
      <path d="M0 442h640" stroke={paper} strokeDasharray="92 38" strokeWidth="8" />
      <path d="M54 342v-78l91-27 88-91h169l98 98 77 22 21 64-18 24H69Z" fill={shade} />
      <path d="M175 235l74-75h69v75Zm164-75h54l81 75H339Z" fill={paper} />
      <path d="M54 270l531 13 10 36H54Z" fill={paint} />
      <path d="M510 266h65l8 15h-55Z" fill={paper} />
      {[159, 486].map((x) => (
        <g key={x}>
          <circle cx={x} cy="337" r="60" fill={shade} />
          <circle cx={x} cy="337" r="37" fill={ink} stroke={paper} strokeWidth="8" />
          <circle cx={x} cy="337" r="12" fill={gold} />
        </g>
      ))}
    </g>
  );
}

function Subject({ t }: { t: SiteTemplate }) {
  switch (t.category) {
    case "gym_fitness":
      return <Strength />;
    case "restaurant":
      return t.heroArt === "coffee" || t.slug.includes("cafe") ? <Cafe /> : <Platter />;
    case "sweets_bakery":
      return <Cafe />;
    case "catering":
      return <Platter />;
    case "hospital_clinic":
      return <Terrace clinic />;
    case "real_estate":
    case "home_services":
    case "interior_design":
      return <Terrace />;
    case "photography":
      return <Camera />;
    case "hotel_travel":
    case "agri_store":
      return <Mountains />;
    case "coaching_education":
      return <Books />;
    case "automobile":
      return <Road />;
    default:
      return <Bloom bottles={t.category === "salon_spa"} />;
  }
}

export function BusinessArt({ template: t, wide = false }: { template: SiteTemplate; wide?: boolean }) {
  return (
    <svg
      className={wide ? "absolute top-0 right-0 h-[48%] w-full @4xl:h-full @4xl:w-[54%]" : "absolute inset-0 size-full"}
      aria-hidden="true"
      viewBox="0 0 640 500"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
    >
      <circle cx="444" cy="138" r="98" fill={paper} opacity=".58" />
      {[180, 222, 264, 306].map((r) => (
        <circle key={r} cx="320" cy="250" r={r} stroke={paper} strokeWidth="1.5" opacity=".38" />
      ))}
      <path d="M0 382L640 141V500H0Z" fill={ink} opacity=".13" />
      <Subject t={t} />
    </svg>
  );
}
