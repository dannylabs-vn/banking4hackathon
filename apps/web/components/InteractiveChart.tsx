"use client";

import { useEffect, useRef } from "react";
import {
  createChart,
  AreaSeries,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type UTCTimestamp,
} from "lightweight-charts";
import type { HistoryPoint } from "../lib/api";

/** Green palette for an up-trend (line + shaded area). */
const UP = {
  line: "#16a34a",
  top: "rgba(22, 163, 74, 0.28)",
  bottom: "rgba(22, 163, 74, 0)",
};

/** Red palette for a down-trend (line + shaded area). */
const DOWN = {
  line: "#dc2626",
  top: "rgba(220, 38, 38, 0.28)",
  bottom: "rgba(220, 38, 38, 0)",
};

interface InteractiveChartProps {
  /** Real close-price series from the API (UNIX seconds + close). */
  data: HistoryPoint[];
  /** Colors the area/line green (up) or red (down). */
  positive: boolean;
  /** Optional previous-close reference line (the dashed level). */
  previousClose: number | null;
}

/**
 * A real, interactive financial chart backed by TradingView's lightweight-charts.
 * It renders the API's real close-price series with a hover crosshair, mouse-wheel
 * zoom, drag-to-pan, time/price axes and a dashed previous-close reference line.
 * The chart instance is created once; data, color and reference line update on change.
 */
export function InteractiveChart({
  data,
  positive,
  previousClose,
}: InteractiveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const priceLineRef = useRef<IPriceLine | null>(null);

  // Create the chart instance once on mount; tear it down on unmount.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: "#64748b",
      },
      grid: {
        vertLines: { color: "#eef2f6" },
        horzLines: { color: "#eef2f6" },
      },
      crosshair: {
        vertLine: {
          color: "#94a3b8",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#0f172a",
        },
        horzLine: {
          color: "#94a3b8",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: "#0f172a",
        },
      },
      rightPriceScale: { borderColor: "#e2e8f0" },
      timeScale: {
        borderColor: "#e2e8f0",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 2,
      },
    });

    // Initial palette is corrected immediately by the data effect below.
    const series = chart.addSeries(AreaSeries, {
      lineColor: UP.line,
      topColor: UP.top,
      bottomColor: UP.bottom,
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
    });

    chartRef.current = chart;
    seriesRef.current = series;

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      priceLineRef.current = null;
    };
  }, []);

  // Push the real data, recolor by trend and (re)draw the reference line on change.
  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const palette = positive ? UP : DOWN;
    series.applyOptions({
      lineColor: palette.line,
      topColor: palette.top,
      bottomColor: palette.bottom,
    });

    series.setData(
      data.map((point) => ({
        time: point.t as UTCTimestamp,
        value: point.close,
      })),
    );

    if (priceLineRef.current) {
      series.removePriceLine(priceLineRef.current);
      priceLineRef.current = null;
    }
    if (previousClose != null) {
      priceLineRef.current = series.createPriceLine({
        price: previousClose,
        color: "#94a3b8",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Prev Close",
      });
    }

    chart.timeScale().fitContent();
  }, [data, positive, previousClose]);

  return <div ref={containerRef} style={{ width: "100%", height: "320px" }} />;
}
