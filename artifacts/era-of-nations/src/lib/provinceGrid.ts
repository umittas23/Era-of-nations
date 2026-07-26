/**
 * Optimization 1: ProvinceGrid — Spatial Hash for O(1) Province Lookup
 *
 * Divides the SVG coordinate space into a 2D grid of cells.
 * Each cell stores the IDs of provinces whose bounding boxes overlap it.
 * A click/hover at (x,y) → look up one cell → get ≤5 candidates → done.
 *
 * This replaces per-path SVG hit-testing for click delegation, giving O(1)
 * province identification instead of the browser testing against ~2000 paths.
 */

const GRID_COLS = 80;  // columns across the 1000-wide SVG
const GRID_ROWS = 40;  // rows across the 500-tall SVG

export class ProvinceGrid {
  private readonly cells: string[][];       // [row * COLS + col] → province IDs
  private readonly cellW: number;
  private readonly cellH: number;
  private readonly svgWidth: number;
  private readonly svgHeight: number;

  /**
   * @param svgWidth   - SVG viewBox width (typically 1000)
   * @param svgHeight  - SVG viewBox height (typically 500)
   * @param bounds     - Map of provinceId → [x0, y0, x1, y1] bounding box
   */
  constructor(
    svgWidth: number,
    svgHeight: number,
    bounds: Map<string, [number, number, number, number]>,
  ) {
    this.svgWidth  = svgWidth;
    this.svgHeight = svgHeight;
    this.cellW = svgWidth  / GRID_COLS;
    this.cellH = svgHeight / GRID_ROWS;
    this.cells = Array.from({ length: GRID_COLS * GRID_ROWS }, () => [] as string[]);

    // Register every province into all cells its bounding box overlaps.
    for (const [pid, [x0, y0, x1, y1]] of bounds) {
      const minCol = Math.max(0, Math.floor(x0 / this.cellW));
      const maxCol = Math.min(GRID_COLS - 1, Math.floor(x1 / this.cellW));
      const minRow = Math.max(0, Math.floor(y0 / this.cellH));
      const maxRow = Math.min(GRID_ROWS - 1, Math.floor(y1 / this.cellH));
      for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
          this.cells[row * GRID_COLS + col]!.push(pid);
        }
      }
    }
  }

  /**
   * Return candidate province IDs for the given SVG-coordinate point.
   * Typically returns 1-5 IDs; exact province is confirmed by the SVG element itself.
   * O(1) — just an index into a pre-built array.
   */
  getCandidates(svgX: number, svgY: number): string[] {
    const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(svgX / this.cellW)));
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(svgY / this.cellH)));
    return this.cells[row * GRID_COLS + col] ?? [];
  }

  /**
   * Like getCandidates but also includes the 8 neighboring cells.
   * This guards against float-precision edge cases where a province's bounding-box
   * sits exactly on a cell boundary and the lookup lands in the wrong cell.
   * Returns a deduplicated list.
   */
  getCandidatesWithNeighbors(svgX: number, svgY: number): string[] {
    const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(svgX / this.cellW)));
    const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(svgY / this.cellH)));
    const seen = new Set<string>();
    const result: string[] = [];
    for (let r = Math.max(0, row - 1); r <= Math.min(GRID_ROWS - 1, row + 1); r++) {
      for (let c = Math.max(0, col - 1); c <= Math.min(GRID_COLS - 1, col + 1); c++) {
        for (const pid of this.cells[r * GRID_COLS + c] ?? []) {
          if (!seen.has(pid)) { seen.add(pid); result.push(pid); }
        }
      }
    }
    return result;
  }

  /** Convert a screen-space (clientX/Y) point to SVG coordinates given the current pan/zoom transform. */
  screenToSvg(
    screenX: number,
    screenY: number,
    svgRect: DOMRect,
    tx: number,     // current pan translate X (viewbox units)
    ty: number,     // current pan translate Y (viewbox units)
    k: number,      // current zoom scale
  ): [number, number] {
    // How many viewbox units per CSS pixel (accounting for preserveAspectRatio)
    const cssScale = Math.min(svgRect.width / this.svgWidth, svgRect.height / this.svgHeight);
    const localX   = (screenX - svgRect.left)  / cssScale; // viewbox pixels
    const localY   = (screenY - svgRect.top)   / cssScale;
    // Invert the g.transform  translate(tx, ty) scale(k)
    const svgX = (localX - tx) / k;
    const svgY = (localY - ty) / k;
    return [svgX, svgY];
  }
}
