import Konva from "konva";
import type { EnemyDef } from "../../model/types";

// Used by moving enemies and the tutorial, so their shapes and colors stay in sync.
export function makeEnemyShape(def: EnemyDef, radius: number): Konva.Shape {
  const config = {
    fill: def.color,
    stroke: "#ffffff",
    strokeWidth: 2,
    listening: false,
  };

  switch (def.id) {
    case "fast":
      return new Konva.Line({
        ...config,
        points: [radius, 0, -radius, -radius * 0.8, -radius * 0.4, 0, -radius, radius * 0.8],
        closed: true,
        lineJoin: "round",
      });

    case "tank":
      return new Konva.RegularPolygon({
        ...config,
        sides: 6,
        radius,
        stroke: "#568b36",
        strokeWidth: 4,
        lineJoin: "round",
      });

    default:
      return new Konva.Circle({
        ...config,
        radius,
      });
  }
}
