import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Highlight } from "./airport-picker";

const html = (text: string, query: string) => renderToStaticMarkup(createElement(Highlight, { text, query })).replace(/<mark[^>]*>/, "[").replace("</mark>", "]");

describe("Highlight", () => {
  it("marks the matched word start, ignoring case and accents", () => {
    expect(html("São Paulo — All airports", "sao pa")).toBe("[São Pa]ulo — All airports");
    expect(html("John F. Kennedy International Airport", "kenn")).toBe("John F. [Kenn]edy International Airport");
    expect(html("Newark Liberty", "ark")).toBe("Newark Liberty"); // not a word start
    expect(html("Paris", "")).toBe("Paris");
    expect(html("John F. Kennedy Airport", "john f kennedy")).toBe("[John F. Kennedy] Airport"); // ". " folds to one space
  });
});
