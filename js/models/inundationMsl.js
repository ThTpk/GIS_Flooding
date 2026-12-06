/**
 * inundationMsl.js
 * โมดูลประเมินพื้นที่น้ำท่วมตามระดับความสูงจากระดับน้ำทะเลปานกลาง (m MSL / ม.รทก.)
 * คำนวณสถิติเฉพาะพื้นที่ภายในแนวเขตจริง ต.ตาสิทธิ์ (tasit_boundary.geojson, 63.70 ตร.กม.)
 */

export function assessInundationByMsl(grid, tasitParams, demData, boundaryGeoJson, floodLevelMsl) {
  const H = Number(floodLevelMsl);
  const vElevMap = demData?.verified_points_msl || {};
  const refAreaSqkm = boundaryGeoJson?.metadata?.area_sqkm_ref || 63.7;

  let boundaryCells = 0;
  let floodedBoundaryCells = 0;
  let maxDepthM = 0;
  let sumDepthFlooded = 0;

  for (const cell of grid.cells) {
    const depth = Math.max(0, H - cell.elevationM);
    cell.mslFloodDepthM = depth;
    cell.isFloodedByMsl = depth > 0;

    if (cell.inTasitBoundary) {
      boundaryCells++;
      if (depth > 0) {
        floodedBoundaryCells++;
        sumDepthFlooded += depth;
        if (depth > maxDepthM) maxDepthM = depth;
      }
    }
  }

  const totalCells = boundaryCells || grid.cells.length || 1;
  const floodedPct = (floodedBoundaryCells / totalCells) * 100;
  const estimatedFloodedSqkm = (floodedPct / 100) * refAreaSqkm;
  const avgDepthFloodedM = floodedBoundaryCells > 0 ? sumDepthFlooded / floodedBoundaryCells : 0;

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

  const villagePoints = tasitParams.spatial_reference.verified_points.filter((p) => p.category === 'village');
  const villageInundation = villagePoints.map((v) => {
    const vCells = grid.cells.filter((c) => c.inTasitBoundary && c.villageId === v.id);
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
    floodedCells: floodedBoundaryCells,
    totalCells,
    floodedPct,
    refAreaSqkm,
    estimatedFloodedSqkm,
    maxDepthM,
    avgDepthFloodedM,
    verifiedAssessment,
    villageInundation
  };
}
