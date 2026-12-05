/**
 * inundationMsl.js
 * โมดูลประเมินพื้นที่น้ำท่วมตามระดับความสูงจากระดับน้ำทะเลปานกลาง (m MSL / ม.รทก.)
 * อ้างอิงความสูงจาก Copernicus DEM GLO-90 (tasit_dem_elevation.json)
 */

/**
 * ประเมินผลกระทบน้ำท่วม ณ ระดับน้ำทะเลปานกลาง floodLevelMsl (เมตร รทก.)
 */
export function assessInundationByMsl(grid, tasitParams, demData, floodLevelMsl) {
  const H = Number(floodLevelMsl);
  const vElevMap = demData?.verified_points_msl || {};

  // 1. ประเมินรายกริดเซลล์
  let floodedCells = 0;
  let maxDepthM = 0;
  let sumDepthFlooded = 0;

  for (const cell of grid.cells) {
    const depth = Math.max(0, H - cell.elevationM);
    cell.mslFloodDepthM = depth;
    cell.isFloodedByMsl = depth > 0;
    if (depth > 0) {
      floodedCells++;
      sumDepthFlooded += depth;
      if (depth > maxDepthM) maxDepthM = depth;
    }
  }

  const totalCells = grid.cells.length || 1;
  const floodedPct = (floodedCells / totalCells) * 100;
  const avgDepthFloodedM = floodedCells > 0 ? sumDepthFlooded / floodedCells : 0;

  // 2. ประเมินรายจุดอ้างอิงจริงทั้ง 9 จุด (เรียงจากระดับพื้นดินต่ำสุด -> สูงสุด)
  const verifiedAssessment = tasitParams.spatial_reference.verified_points
    .map((pt) => {
      const groundMsl = Number(vElevMap[pt.id] ?? 0);
      const depthM = Math.max(0, H - groundMsl);
      const clearanceM = groundMsl - H;
      return {
        id: pt.id,
        name_th: pt.name_th,
        category: pt.category,
        moo: pt.moo || null,
        lat: pt.lat,
        lon: pt.lon,
        groundMsl,
        isFlooded: depthM > 0,
        depthM,
        clearanceM,
        source: pt.source
      };
    })
    .sort((a, b) => a.groundMsl - b.groundMsl);

  // 3. ประเมินสัดส่วนพื้นที่ถูกน้ำท่วมรายหมู่บ้าน (ม.1–ม.4)
  const villagePoints = tasitParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const villageInundation = villagePoints.map((v) => {
    const vCells = grid.cells.filter((c) => c.villageId === v.id);
    const vFlooded = vCells.filter((c) => c.isFloodedByMsl);
    const pct = vCells.length ? (vFlooded.length / vCells.length) * 100 : 0;
    const minGround = vCells.length ? Math.min(...vCells.map((c) => c.elevationM)) : 0;
    const maxGround = vCells.length ? Math.max(...vCells.map((c) => c.elevationM)) : 0;
    const refPointMsl = Number(vElevMap[v.id] ?? 0);
    const maxVDepth = vFlooded.length ? Math.max(...vFlooded.map((c) => c.mslFloodDepthM)) : 0;

    return {
      id: v.id,
      name_th: v.name_th,
      refPointMsl,
      minGroundMsl: minGround,
      maxGroundMsl: maxGround,
      floodedPct: pct,
      maxDepthM: maxVDepth,
      refPointFlooded: H > refPointMsl,
      refPointDepthM: Math.max(0, H - refPointMsl)
    };
  });

  return {
    floodLevelMsl: H,
    floodedCells,
    totalCells,
    floodedPct,
    maxDepthM,
    avgDepthFloodedM,
    verifiedAssessment,
    villageInundation
  };
}
