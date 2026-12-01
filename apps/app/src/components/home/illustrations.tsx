/**
 * Ilustrações do quadro `0.2 · Ilustrações SVG · Cultos & Cenários` do
 * `new-open-ministry.pen`, usadas na Home.
 *
 * A geometria é a do arquivo; as cores usam os tokens `santuario-*` no lugar
 * dos hex do desenho (os azuis da cena noturna viram pinho para caber na
 * paleta).
 */
export function CelebrationArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-pinho-suave" : ""}`.trim()}
    >
      <path transform="translate(96 12)" d="M17 3.4c7.65 0 13.6 5.95 13.6 13.6 0 7.65-5.95 13.6-13.6 13.6-7.65 0-13.6-5.95-13.6-13.6 0-7.65 5.95-13.6 13.6-13.6z" className="fill-santuario-ambar" />
      <path transform="translate(14 28)" d="M6.08 64v-30.4c0-20.8 15.2-30.4 31.92-30.4 16.72 0 31.92 9.6 31.92 30.4v30.4z" className="fill-santuario-pinho" />
      <path transform="translate(64 40)" d="M6.08 52v-24.7c0-16.9 15.2-24.7 31.92-24.7 16.72 0 31.92 7.8 31.92 24.7v24.7z" className="fill-santuario-terra" />
      <path transform="translate(10 60)" d="M1.27 12.184q4.735-2.254 9.853-3.299 4.547-.929 9.663-.949 4.231-.018 9.458 .601 2.078 .246 4.664 .632 1.546 .231 4.629 .723 2.9 .463 4.348 .681 2.404 .361 4.328 .598 4.777 .587 8.612 .639 4.567 .062 8.598-.603 4.506-.744 8.667-2.442l.024-.01 .025-.009q4.205-1.549 8.591-2.153 3.876-.534 8.085-.351 3.463 .151 7.592 .82 1.63 .264 3.625 .649 1.188 .23 3.521 .706 2.339 .478 3.489 .699 1.9 .365 3.394 .6 3.669 .575 6.525 .603 3.352 .033 6.24-.66 3.202-.768 6.123-2.49 .257-.151 .553-.193 .295-.041 .584 .033 .289 .075 .527 .254 .238 .18 .39 .437 .151 .257 .193 .552 .042 .296-.033 .585-.075 .289-.254 .527-.18 .238-.437 .39-3.308 1.95-6.946 2.822-3.248 .779-6.969 .743-3.075-.031-6.96-.64-1.546-.242-3.497-.617-1.166-.225-3.522-.705-2.317-.473-3.49-.7-1.95-.377-3.535-.634-3.956-.64-7.244-.784-3.937-.171-7.545 .326-4.063 .56-7.963 1.996l-.519-1.407 .567 1.389q-4.474 1.825-9.313 2.624-4.294 .708-9.127 .642-3.997-.054-8.937-.661-1.964-.241-4.408-.609-1.461-.219-4.375-.684-3.068-.49-4.599-.719-2.541-.379-4.573-.62-5.046-.597-9.094-.581-4.819 .02-9.074 .889-4.761 .972-9.165 3.069-.269 .128-.567 .143-.298 .016-.58-.084-.281-.1-.502-.3-.222-.199-.35-.469-.128-.269-.144-.567-.015-.298 .085-.579 .1-.282 .299-.503 .2-.222 .47-.35z" className="stroke-santuario-sobre-hero" />
    </svg>
  );
}

export function PrayerArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-pinho-profundo" : ""}`.trim()}
    >
      <path transform="translate(94 14)" d="M20.4 4.25c-7.65 .85-13.6 6.8-13.6 14.45 0 7.65 5.95 12.75 13.6 11.9-5.1-2.55-6.8-7.65-6.8-12.75 0-5.95 2.55-11.05 6.8-13.6z" className="fill-santuario-ambar" />
      <path transform="translate(26 26)" d="M42 3.3l35.28 62.7h-70.56z" opacity="33%" className="fill-santuario-pinho" />
      <path transform="translate(8 58)" d="M0 34c29.571-22.1 65.057-27.2 96.6-17 19.714 6.8 31.543 1.7 41.4-3.4v20.4z" className="fill-santuario-pinho-profundo" />
      <circle transform="translate(26 20)" cx="3" cy="3" r="3" className="fill-santuario-menta" />
      <circle transform="translate(54 14)" cx="2" cy="2" r="2" className="fill-santuario-ouro-sagrado" />
    </svg>
  );
}

export function CommunionArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-ambar-fundo" : ""}`.trim()}
    >
      <path transform="translate(46 10)" d="M31 4.133c14.467 0 26.867 12.4 26.867 26.867 0 14.467-12.4 26.867-26.867 26.867-14.467 0-26.867-12.4-26.867-26.867 0-14.467 12.4-26.867 26.867-26.867z" opacity="27%" className="fill-santuario-ambar" />
      <path transform="translate(52 22)" d="M10 6.788h30l-3.333 18.667c-1.667 8.484-6.667 11.878-11.667 11.878-5 0-10-3.394-11.667-11.878zM22.5 37.333h5v10.182h9.167v5.091h-23.334v-5.091h9.167z" className="fill-santuario-terra" />
      <path transform="translate(18 56)" d="M3.52 18.615c0-10.153 8.8-15.23 18.48-15.23 9.68 0 18.48 5.077 18.48 15.23z" className="fill-santuario-pinho" />
    </svg>
  );
}

export function RehearsalArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-pinho-profundo" : ""}`.trim()}
    >
      <circle transform="translate(86 14)" cx="21" cy="21" r="21" className="fill-santuario-ambar" />
      <circle transform="translate(24 42)" cx="16" cy="16" r="16" className="fill-santuario-terra" />
      <path transform="translate(10 24)" d="M2.699 23.685q3.95-3.94 8.339-5.726 3.959-1.612 8.484-1.545 1.996 .029 4.189 .383 1.932 .311 4.14 .896 1.823 .484 4.105 1.229 1.359 .444 4.083 1.39 2.774 .962 4.166 1.417 2.305 .751 4.159 1.243 2.208 .584 4.153 .905 2.165 .356 4.15 .411 4.41 .122 8.372-1.258 4.495-1.565 8.758-5.162 3.915-3.195 8.158-4.479 3.79-1.147 8.027-.822 1.861 .142 3.881 .571 1.778 .377 3.784 1.001 1.653 .513 3.696 1.269 1.214 .45 3.616 1.388 2.508 .978 3.748 1.434 2.044 .751 3.662 1.235 1.914 .571 3.569 .875 1.826 .334 3.468 .369 1.759 .036 3.38-.269 1.724-.325 3.348-1.048 3.562-1.585 6.855-5.197 .214-.235 .502-.371 .289-.135 .606-.15 .318-.014 .618 .094 .299 .108 .534 .322 .235 .215 .371 .503 .135 .288 .15 .606 .014 .318-.094 .617-.108 .299-.322 .535-3.745 4.108-7.92 5.965-3.78 1.682-8.095 1.592-1.899-.04-3.978-.421-1.827-.335-3.907-.956-1.713-.512-3.851-1.297-1.27-.467-3.807-1.457-2.377-.928-3.564-1.368-1.963-.726-3.534-1.214-1.866-.58-3.5-.927-1.812-.385-3.461-.511-3.639-.278-6.855 .695-3.637 1.1-7.022 3.862-4.715 3.978-9.769 5.738-4.516 1.573-9.512 1.435-2.202-.061-4.582-.453-2.096-.345-4.452-.969-1.942-.514-4.332-1.294-1.421-.464-4.223-1.436-2.697-.936-4.028-1.371-2.196-.718-3.931-1.177-2.054-.545-3.83-.831-1.962-.317-3.726-.343-1.894-.027-3.638 .278-1.852 .323-3.592 1.032-3.792 1.543-7.287 5.028-.225 .225-.519 .346-.294 .122-.613 .121-.318 0-.612-.122-.294-.123-.518-.348-.225-.225-.346-.52-.122-.294-.121-.612 0-.318 .122-.612 .122-.294 .348-.519z" className="stroke-santuario-sobre-hero" />
      <path transform="translate(10 46)" d="M4.444 15.618q3.873 1.896 8.129 2.626 3.826 .657 8.237 .411 3.726-.208 8.453-1.111 1.911-.364 4.32-.905 1.454-.326 4.388-1.016 3.043-.715 4.58-1.059 2.575-.577 4.66-.974 5.261-1.001 9.586-1.262 5.243-.317 9.971 .374 5.339 .781 10.345 2.882l-.542 1.291 .494-1.31q4.88 1.838 9.749 2.469 4.278 .555 8.739 .195 3.69-.297 7.934-1.27 1.688-.387 3.718-.937 1.218-.331 3.579-1.006 1.765-.506 2.629-.745 1.442-.399 2.571-.679 2.826-.701 5.01-.971 2.646-.328 4.905-.11 2.546 .246 4.814 1.198 .257 .108 .453 .306 .196 .198 .301 .455 .106 .258 .104 .537-.001 .278-.109 .535-.107 .257-.305 .453-.198 .196-.456 .301-.258 .105-.536 .104-.279-.001-.535-.109-1.877-.788-4-.993-1.952-.189-4.291 .101-2.018 .251-4.682 .911-1.092 .271-2.497 .66-.852 .236-2.606 .738-2.379 .68-3.616 1.016-2.084 .565-3.825 .964-4.442 1.019-8.335 1.332-4.754 .383-9.324-.209-5.191-.673-10.376-2.626l-.024-.009-.024-.01q-4.679-1.964-9.667-2.693-4.443-.649-9.397-.35-4.147 .25-9.232 1.218-2.041 .388-4.572 .955-1.522 .341-4.549 1.053-2.949 .693-4.417 1.022-2.453 .551-4.408 .924-4.91 .937-8.822 1.155-4.728 .264-8.866-.446-4.653-.798-8.887-2.872-.25-.122-.434-.331-.185-.209-.275-.472-.09-.264-.073-.542 .018-.278 .14-.528 .123-.25 .332-.434 .208-.184 .472-.274 .263-.091 .541-.073 .278 .017 .528 .14z" className="stroke-santuario-menta" />
    </svg>
  );
}

export function YouthArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-terra-fundo" : ""}`.trim()}
    >
      <path transform="translate(18 22)" d="M26 3.459l22.533 57.082h-45.066z" className="fill-santuario-terra" />
      <path transform="translate(56 12)" d="M32 3.7l28.343 66.6h-56.686z" className="fill-santuario-ambar" />
      <path transform="translate(102 14)" d="M14 1.75l3.5 8.75 8.75 3.5-8.75 3.5-3.5 8.75-3.5-8.75-8.75-3.5 8.75-3.5z" className="fill-santuario-pinho" />
    </svg>
  );
}

export function NoSchedulesArt({ withFrame = false, className }: {
  withFrame?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 155 92"
      fill="none"
      aria-hidden="true"
      className={`${className ?? ""} ${withFrame ? "fill-santuario-alabastro" : ""}`.trim()}
    >
      <circle transform="translate(86 14)" cx="16" cy="16" r="16" className="fill-santuario-ambar" />
      <path transform="translate(34 24)" d="M6 12c0-4 3-6 7-6h38c4 0 7 2 7 6v32c0 4-3 6-7 6h-38c-4 0-7-2-7-6z" className="fill-santuario-pinho" />
      <path transform="translate(48 40)" d="M5.414 10.586l9 9-1.414 1.414-1.375-1.452 19-18q.288-.274 .66-.416 .371-.142 .769-.131 .398 .01 .761 .173 .363 .162 .637 .451 .274 .288 .416 .66 .142 .371 .131 .769-.01 .398-.173 .761-.162 .363-.451 .637l-19 18q-.283 .269-.647 .411-.364 .142-.755 .137-.391-.005-.751-.157-.36-.152-.636-.429l-9-9q-.282-.281-.434-.649-.152-.367-.152-.765 0-.398 .152-.765 .152-.368 .434-.649 .281-.282 .649-.434 .367-.152 .765-.152 .398 0 .765 .152 .368 .152 .649 .434z" className="stroke-santuario-sobre-hero" />
    </svg>
  );
}
