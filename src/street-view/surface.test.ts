import { describe, expect, it, vi } from "vitest";
import type { Picture } from "../assets/artwork";
import { VIEW_WIDTH } from "../rules/map";
import { VIEW_HEIGHT } from "./street-view";
import { canvasSurface } from "./surface";

interface FakeSmallCanvas {
  width: number;
  height: number;
  readonly putImageData: ReturnType<typeof vi.fn>;
  readonly createImageData: ReturnType<typeof vi.fn>;
  getContext(kind: string): unknown;
}

function fakeMainCanvas(options?: {
  readonly mainContextNull?: boolean;
  readonly smallContextNull?: boolean;
}) {
  const created: FakeSmallCanvas[] = [];
  const mainContext = {
    fillStyle: "",
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  };
  const ownerDocument = {
    createElement: vi.fn((tag: string) => {
      expect(tag).toBe("canvas");
      const putImageData = vi.fn();
      const createImageData = vi.fn((width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }));
      const small: FakeSmallCanvas = {
        width: 0,
        height: 0,
        putImageData,
        createImageData,
        getContext: (kind: string) =>
          kind === "2d" && !options?.smallContextNull
            ? { createImageData, putImageData }
            : null,
      };
      created.push(small);
      return small;
    }),
  };
  const canvas = {
    width: 0,
    height: 0,
    ownerDocument,
    getContext: (kind: string) =>
      kind === "2d" && !options?.mainContextNull ? mainContext : null,
  };
  return {
    canvas: canvas as unknown as HTMLCanvasElement,
    mainContext,
    ownerDocument,
    created,
  };
}

describe("canvasSurface", () => {
  it("sets the canvas size to the street view and forwards fill", () => {
    const { canvas, mainContext } = fakeMainCanvas();
    const surface = canvasSurface(canvas);
    expect([canvas.width, canvas.height]).toEqual([VIEW_WIDTH, VIEW_HEIGHT]);

    surface.fill("#123456", 4, 5, 10, 20);
    expect(mainContext.fillStyle).toBe("#123456");
    expect(mainContext.fillRect).toHaveBeenCalledWith(4, 5, 10, 20);
  });

  it("throws an Error when the canvas has no 2d context", () => {
    const { canvas } = fakeMainCanvas({ mainContextNull: true });
    expect(() => canvasSurface(canvas)).toThrow(Error);
  });

  it("creates, fills and caches one small canvas per picture object", () => {
    const { canvas, mainContext, ownerDocument, created } = fakeMainCanvas();
    const surface = canvasSurface(canvas);
    const first: Picture = {
      width: 2,
      height: 1,
      data: Uint8ClampedArray.from([10, 20, 30, 255, 40, 50, 60, 0]),
    };
    const second: Picture = {
      width: 1,
      height: 1,
      data: Uint8ClampedArray.from([70, 80, 90, 255]),
    };

    surface.draw(first, 12, 34);
    expect(ownerDocument.createElement).toHaveBeenCalledTimes(1);
    expect(created[0].width).toBe(2);
    expect(created[0].height).toBe(1);
    expect(created[0].createImageData).toHaveBeenCalledWith(2, 1);
    const [imageData, putX, putY] = created[0].putImageData.mock.calls[0] as [
      ImageData,
      number,
      number,
    ];
    expect([putX, putY]).toEqual([0, 0]);
    expect(imageData.data).toEqual(first.data);
    expect(mainContext.drawImage).toHaveBeenCalledWith(created[0], 12, 34);

    // Drawing the same picture again reuses its cached small canvas.
    surface.draw(first, 56, 78);
    expect(ownerDocument.createElement).toHaveBeenCalledTimes(1);
    expect(mainContext.drawImage).toHaveBeenLastCalledWith(created[0], 56, 78);

    // A different picture gets its own small canvas.
    surface.draw(second, 1, 2);
    expect(ownerDocument.createElement).toHaveBeenCalledTimes(2);
    expect(mainContext.drawImage).toHaveBeenLastCalledWith(created[1], 1, 2);
  });

  it("throws an Error when the small canvas has no 2d context", () => {
    const { canvas } = fakeMainCanvas({ smallContextNull: true });
    const surface = canvasSurface(canvas);
    const picture: Picture = {
      width: 1,
      height: 1,
      data: Uint8ClampedArray.from([1, 2, 3, 255]),
    };
    expect(() => surface.draw(picture, 0, 0)).toThrow(Error);
  });
});
