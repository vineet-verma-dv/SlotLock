import React, { useMemo } from "react";
import HeatMap from "@uiw/react-heat-map";

const PANEL_COLORS = {
  0: "#131626",
  1: "#3b1d78",
  3: "#5b21b6",
  5: "#7c3aed",
  8: "#38bdf8",
};

function toDateKey(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().split("T")[0];
}

const HeatMapProfile = ({ repositories = [] }) => {
  const { activityData, totalContributions, startDate } = useMemo(() => {
    const counts = new Map();
    const bump = (value) => {
      const key = toDateKey(value);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    };

    for (const repo of repositories) {
      bump(repo.createdAt);
      if (repo.updatedAt && repo.updatedAt !== repo.createdAt) {
        bump(repo.updatedAt);
      }
      for (const file of repo.files || []) {
        bump(file.uploadedAt);
      }
      for (const slot of repo.slots || []) {
        bump(slot.createdAt);
      }
    }

    const end = new Date();
    const start = new Date();
    start.setMonth(end.getMonth() - 8);

    const data = [];
    let total = 0;
    const cursor = new Date(start);
    while (cursor <= end) {
      const key = cursor.toISOString().split("T")[0];
      const count = counts.get(key) || 0;
      total += count;
      if (count > 0) {
        data.push({ date: key, count });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      activityData: data,
      totalContributions: total,
      startDate: start,
    };
  }, [repositories]);

  return (
    <div className="heatmap-card">
      <h4 className="heatmap-title">
        {totalContributions}{" "}
        {totalContributions === 1 ? "contribution" : "contributions"} in the
        last 8 months
      </h4>
      <HeatMap
        className="HeatMapProfile"
        style={{ width: "100%", color: "#9499b8" }}
        value={activityData}
        weekLabels={["", "Mon", "", "Wed", "", "Fri", ""]}
        startDate={startDate}
        endDate={new Date()}
        rectSize={12}
        space={3}
        rectProps={{
          rx: 2,
        }}
        panelColors={PANEL_COLORS}
      />
    </div>
  );
};

export default HeatMapProfile;
