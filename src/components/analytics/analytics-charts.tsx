"use client";

import { useTheme } from "next-themes";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function AnalyticsCharts({
  byCategory,
  byBuilding,
  byStatus,
  byPriority = [],
  dailyTrend,
}: {
  byCategory: Array<{ name: string; count: number }>;
  byBuilding: Array<{ name: string; count: number }>;
  byStatus: Array<{ name: string; count: number }>;
  byPriority?: Array<{ name: string; count: number }>;
  dailyTrend: Array<{ date: string; reports: number }>;
}) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  const axisTick = { fontSize: 11, fill: isDark ? "#94a3b8" : "#475569" };
  const gridStroke = isDark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.1)";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0f172a" : "#ffffff",
    border: isDark ? "1px solid #334155" : "1px solid #e2e8f0",
    borderRadius: "0.5rem",
    color: isDark ? "#f8fafc" : "#0f172a",
    fontSize: "12px",
  };
  const barCursor = { fill: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(15, 23, 42, 0.05)" };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Issues by Category</CardTitle>
          <CardDescription>Distribution across facility &amp; IT domains</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byCategory}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" tick={axisTick} stroke={gridStroke} />
              <YAxis allowDecimals={false} tick={axisTick} stroke={gridStroke} />
              <Tooltip contentStyle={tooltipStyle} cursor={barCursor} />
              <Bar dataKey="count" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Issues by Building</CardTitle>
          <CardDescription>Reported maintenance volume per campus building</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byBuilding}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" tick={axisTick} stroke={gridStroke} />
              <YAxis allowDecimals={false} tick={axisTick} stroke={gridStroke} />
              <Tooltip contentStyle={tooltipStyle} cursor={barCursor} />
              <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Issues by Lifecycle Status</CardTitle>
          <CardDescription>Current state distribution</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byStatus}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="name" tick={{ ...axisTick, fontSize: 10 }} stroke={gridStroke} />
              <YAxis allowDecimals={false} tick={axisTick} stroke={gridStroke} />
              <Tooltip contentStyle={tooltipStyle} cursor={barCursor} />
              <Bar dataKey="count" fill="#38bdf8" radius={[6, 6, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Reporting Trend (IST / Asia-Kolkata)</CardTitle>
          <CardDescription>Daily submitted reports grouped in campus local time</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis dataKey="date" tick={axisTick} stroke={gridStroke} />
              <YAxis allowDecimals={false} tick={axisTick} stroke={gridStroke} />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey="reports"
                stroke="#10b981"
                strokeWidth={2}
                dot={{ r: 4, fill: "#10b981" }}
                activeDot={{ r: 6 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {byPriority.length > 0 && (
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Priority Distribution</CardTitle>
            <CardDescription>Severity breakdown across filtered reports</CardDescription>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byPriority}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                <XAxis dataKey="name" tick={axisTick} stroke={gridStroke} />
                <YAxis allowDecimals={false} tick={axisTick} stroke={gridStroke} />
                <Tooltip contentStyle={tooltipStyle} cursor={barCursor} />
                <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={52} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
