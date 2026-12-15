import { describe, expect, it } from "vitest";
import type { AlsoBought, Book } from "../engine/protocol";
import { alsoBoughtTitle, bestsellersTitle, booksOf, neighbourhoodDiagram, ring, shortTitle, soldText, togetherText } from "./recs";

const book = (index: number, title: string) => ({ index, id: `b${index}`, title }) as Book;
const books = [book(0, "Beowulf"), book(1, "The Iliad"), book(2, "The Odyssey")];
const trace = { structure: "graph", operation: "also bought", steps: [] };

describe("texts", () => {
  it("say one time and many times", () => {
    expect(togetherText(1)).toBe("bought together 1 time");
    expect(togetherText(3)).toBe("bought together 3 times");
    expect(soldText(1)).toBe("1 copy sold");
    expect(soldText(7)).toBe("7 copies sold");
  });

  it("describe runs in plain words", () => {
    expect(bestsellersTitle({ items: [{}, {}], sold_books: 9 } as never)).toBe("Found the top 2 of 9 sold books");
    expect(bestsellersTitle({ items: [{}], sold_books: 1 } as never)).toBe("Found the top 1 of 1 sold book");
    expect(alsoBoughtTitle("Beowulf")).toBe("Looked up who bought “Beowulf” with other books");
  });
});

describe("shortTitle", () => {
  it("keeps short titles and cuts long ones", () => {
    expect(shortTitle("Beowulf", 12)).toBe("Beowulf");
    expect(shortTitle("The Epic of Gilgamesh", 12)).toBe("The Epic of…");
    expect([...shortTitle("x".repeat(40), 10)]).toHaveLength(10);
  });
});

describe("ring", () => {
  it("puts the first node at the top and spreads the rest round the centre", () => {
    const [a, b, c, d] = ring(4, 100, 100, 50, 50);
    expect(a).toEqual({ x: 100, y: 50 });
    expect(b!.x).toBeCloseTo(150);
    expect(b!.y).toBeCloseTo(100);
    expect(c!.y).toBeCloseTo(150);
    expect(d!.x).toBeCloseTo(50);
  });

  it("handles no nodes", () => {
    expect(ring(0, 0, 0, 1, 1)).toEqual([]);
  });
});

describe("neighbourhoodDiagram", () => {
  const result: AlsoBought = {
    book: 0,
    items: [{ book: 2, count: 3 }],
    drawn: [{ book: 2, count: 3 }, { book: 1, count: 1 }, { book: 99, count: 1 }],
    neighbours: 3,
    orders: 5,
    trace,
    naive_steps: 40,
  };

  it("marks the shown books and skips unknown ones", () => {
    const d = neighbourhoodDiagram(result, books);
    expect(d).toEqual({
      kind: "neighbourhood",
      centre: "Beowulf",
      nodes: [
        { book: 2, title: "The Odyssey", weight: 3, chosen: true },
        { book: 1, title: "The Iliad", weight: 1, chosen: false },
      ],
      neighbours: 3,
      orders: 5,
    });
  });
});

describe("booksOf", () => {
  it("maps indices to books in order and drops unknown ones", () => {
    expect(booksOf([{ book: 2 }, { book: 50 }, { book: 0 }], books).map((b) => b.title)).toEqual(["The Odyssey", "Beowulf"]);
  });
});
