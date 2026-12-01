import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { StagePlayer, type StageSong } from "@/components/songs/stage-player";

const baseSong: StageSong = {
  id: "song-1",
  title: "Bondade de Deus",
  artist: "Isaías Saad",
  tone: "G",
  capo: 0,
  bpm: 68,
  timeSignature: "4/4",
  chords: "G C G\nTe amo, Deus",
  hasSectionTags: false,
};

describe("StagePlayer (frame 1.5)", () => {
  test("texto livre: transposto sem inventar cabeçalho de seção", () => {
    const markup = renderToStaticMarkup(
      createElement(StagePlayer, {
        eventId: "event-1",
        eventTitle: "Culto de Celebração",
        songs: [baseSong],
      }),
    );

    expect(markup).toContain("Bondade de Deus");
    expect(markup).toContain("1 de 1 · Ao vivo");
    expect(markup).toContain("68 BPM · 4/4");
    expect(markup).toContain("Auto-rolar");
    expect(markup).toContain("Sair");
    expect(markup).not.toContain("Estrofe");
    expect(markup).not.toContain("Refrão");
    expect(markup).not.toMatch(/#[0-9a-fA-F]{6}/);
  });

  test("com marcadores [Seção] renderiza os cabeçalhos do dado", () => {
    const markup = renderToStaticMarkup(
      createElement(StagePlayer, {
        eventId: "event-1",
        eventTitle: "Culto",
        songs: [
          {
            ...baseSong,
            chords: "[Verso 1]\nG C G\nTe amo, Deus\n\n[Refrão]\nC G\nÉs fiel",
            hasSectionTags: true,
          },
        ],
      }),
    );

    expect(markup).toContain("Verso 1");
    expect(markup).toContain("Refrão");
  });

  test("música sem cifra mostra o aviso, sem bloco vazio", () => {
    const markup = renderToStaticMarkup(
      createElement(StagePlayer, {
        eventId: "event-1",
        eventTitle: "Culto",
        songs: [{ ...baseSong, chords: null }],
      }),
    );

    expect(markup).toContain("ainda não tem cifra cadastrada");
  });
});
