// Decorative artwork stays inside the bundle, including the offline preview.
export function Landscape() {
  return (
    <svg
      className="landscape"
      viewBox="0 0 940 192"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="haze">
          <stop stopColor="var(--bg)" />
          <stop offset=".42" stopColor="var(--bg)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--bg)" />
          <stop offset="1" stopColor="var(--sky)" />
        </linearGradient>
        <linearGradient id="sun" x2="0" y2="1">
          <stop stopColor="#ef9861" />
          <stop offset="1" stopColor="#ffcc92" />
        </linearGradient>
        <path id="fir" d="M0 0l-4 12 2-1-5 11 3-1-5 11 8-1v5h2v-5l8 1-5-11 3 1-5-11 2 1Z" />
      </defs>
      <path fill="url(#sky)" d="M0 0h940v192H0z" />
      <circle cx="683" cy="102" r="55" fill="url(#sun)" />
      <g fill="var(--paper)" opacity=".74">
        <path d="M510 87q10-10 26-7 13-18 36-5 16-1 24 8 23-1 31 4Z" />
        <path d="M732 98q17-8 26-5 13-15 31-6 10-1 14 5 14-1 23 6Z" />
        <path d="M352 116q18-6 30-4 10-12 26-4 15 0 24 8Z" />
      </g>
      <path
        fill="var(--ridge)"
        d="M125 177Q240 168 320 146T426 129Q458 135 487 124T560 115Q581 124 619 119T673 122L746 140 831 103 940 90V192H125Z"
      />
      <path
        fill="var(--dune)"
        d="M326 192Q482 163 529 149T636 127Q676 123 708 110Q733 101 753 108L829 124 940 125V192Z"
      />
      <path
        fill="var(--hill)"
        d="M0 188C173 176 219 132 319 141S431 174 514 162S614 130 690 141S815 155 940 121V192H0Z"
      />
      <path
        fill="var(--grove)"
        d="M427 192C530 179 559 181 630 171S755 136 792 131S845 130 877 112S916 96 940 91V192Z"
      />
      <g fill="var(--pine)">
        <path d="M633 192Q744 180 801 163T940 126V192Z" />
        {Array.from({ length: 52 }, (_, i) => {
          const x = 752 + i * 3.8;
          const scale = (0.21 + Math.cos(i * 7.8) * 0.09 + i * 0.018) * (i % 5 === 0 ? 1.55 : 1);
          return (
            <use
              key={i}
              href="#fir"
              transform={
                'translate(' + x + ' ' + (187 - i * 1.08 - scale * 31) + ') scale(' + scale + ')'
              }
            />
          );
        })}
      </g>
      <path
        d="M306 110C419 102 466 39 531 49S557 113 536 83S629 44 663 37Q750 14 811 54"
        fill="none"
        stroke="var(--flight)"
        strokeDasharray="4 6"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <g transform="translate(810 34) rotate(11)" strokeLinejoin="round">
        <path fill="var(--flight)" d="M0 15L48 0 31 38 21 23 35 10 15 20Z" />
        <path fill="var(--primary)" d="M15 20L40 7 21 23 16 32Z" />
      </g>
      <path fill="url(#haze)" d="M0 0h940v192H0z" />
    </svg>
  );
}
