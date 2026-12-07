import React from "react";

// Machine-readable number strip used by every timing fixture.
// Layout contract (read back by research/remotion/probes/decode.mjs):
//   row r sits at y = ROW_Y0 + r * ROW_H, cells are CELL px squares starting at x = X0.
//   cell 0 = marker (always white when the row is mounted), cells 1..BITS = value bits, MSB first,
//   white = 1, black = 0. An unmounted row shows the gray background (#808080).
//   Values are stored as value + OFFSET so small negative numbers survive.
export const CELL = 20;
export const X0 = 40;
export const ROW_Y0 = 30;
export const ROW_H = 34;
export const BITS = 13;
export const OFFSET = 1000;

export const FrameCode: React.FC<{ row: number; value: number }> = ({ row, value }) => {
  const v = Math.round(value) + OFFSET;
  const cells = [true];
  for (let b = BITS - 1; b >= 0; b--) cells.push(((v >> b) & 1) === 1);
  return (
    <div style={{ position: "absolute", left: X0, top: ROW_Y0 + row * ROW_H, display: "flex" }}>
      {cells.map((on, i) => (
        <div key={i} style={{ width: CELL, height: CELL, background: on ? "#ffffff" : "#000000" }} />
      ))}
    </div>
  );
};
