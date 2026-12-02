/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Proyecto Estación Meteorológica Colegio 5085
 * Gráfico Estadístico D3.js: Histórico de Precipitaciones (Mensual, Anual y Diario)
 * Ubicación: General Güemes, Salta, Argentina (Lat -24.6708, Long -65.0498 · 695 msnm)
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { CloudRain, Calendar, BarChart3, Droplets } from 'lucide-react';
import {
  GUEMES_CLIMATE_NORMALS,
  MONTH_NAMES_SPANISH,
  type DailyClimatologyRecord,
} from '../../lib/historical-climatology-data.ts';

interface D3RainfallHistoryChartProps {
  records: DailyClimatologyRecord[];
  title?: string;
  subtitle?: string;
}

type RainChartMode = 'monthly' | 'annual' | 'daily';

interface RainBarItem {
  label: string;
  tooltipTitle: string;
  rainMm: number;
  normalMm: number | null;
  cumulativeMm: number;
  rainyDays: number;
  maxDayMm: number;
}

export const D3RainfallHistoryChart: React.FC<D3RainfallHistoryChartProps> = ({
  records,
  title = 'Gráfico Estadístico: Histórico de Precipitaciones',
  subtitle = 'Distribución pluviométrica en General Güemes (mm acumulados, comparación con normal climatológica y curva acumulada)',
}) => {
  const [mode, setMode] = useState<RainChartMode>('monthly');
  const [hovered, setHovered] = useState<RainBarItem | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Estadísticas resumen del conjunto analizado
  const stats = useMemo(() => {
    if (records.length === 0) {
      return {
        totalMm: 0,
        rainyDays: 0,
        maxDayMm: 0,
        maxDayDate: '—',
        avgAnnualOrMonthMm: 0,
      };
    }

    let total = 0;
    let rainy = 0;
    let maxMm = 0;
    let maxDate = records[0].date;
    const monthsSeen = new Set<string>();

    for (const r of records) {
      total += r.precipitation_mm;
      if (r.precipitation_mm >= 0.2) rainy++;
      if (r.precipitation_mm > maxMm) {
        maxMm = r.precipitation_mm;
        maxDate = r.date;
      }
      monthsSeen.add(`${r.year}-${r.month}`);
    }

    return {
      totalMm: Number(total.toFixed(1)),
      rainyDays: rainy,
      maxDayMm: Number(maxMm.toFixed(1)),
      maxDayDate: maxDate,
      avgAnnualOrMonthMm: Number((total / Math.max(1, monthsSeen.size)).toFixed(1)),
    };
  }, [records]);

  // Construcción de series según el modo seleccionado
  const chartItems: RainBarItem[] = useMemo(() => {
    if (records.length === 0) return [];

    if (mode === 'annual') {
      const byYear: Record<number, DailyClimatologyRecord[]> = {};
      for (const r of records) {
        if (!byYear[r.year]) byYear[r.year] = [];
        byYear[r.year].push(r);
      }

      const normalAnnual = Object.values(GUEMES_CLIMATE_NORMALS).reduce(
        (acc, m) => acc + m.precip_mm,
        0
      );

      let running = 0;
      return Object.keys(byYear)
        .map(Number)
        .sort((a, b) => a - b)
        .map((yr) => {
          const list = byYear[yr];
          const sum = Number(
            list.reduce((acc, cur) => acc + cur.precipitation_mm, 0).toFixed(1)
          );
          const rainyDays = list.filter((d) => d.precipitation_mm >= 0.2).length;
          const maxDay = Math.max(...list.map((d) => d.precipitation_mm), 0);
          running = Number((running + sum).toFixed(1));
          return {
            label: `${yr}`,
            tooltipTitle: `Año ${yr}`,
            rainMm: sum,
            normalMm: normalAnnual,
            cumulativeMm: running,
            rainyDays,
            maxDayMm: Number(maxDay.toFixed(1)),
          };
        });
    }

    if (mode === 'monthly') {
      const byYearMonth: Record<string, DailyClimatologyRecord[]> = {};
      for (const r of records) {
        const key = `${r.year}-${String(r.month).padStart(2, '0')}`;
        if (!byYearMonth[key]) byYearMonth[key] = [];
        byYearMonth[key].push(r);
      }

      const keys = Object.keys(byYearMonth).sort();
      // Si hay más de 24 meses, mostrar los últimos 24 meses para lectura nítida
      const sliceKeys = keys.length > 24 ? keys.slice(-24) : keys;

      let running = 0;
      return sliceKeys.map((key) => {
        const [yStr, mStr] = key.split('-');
        const y = parseInt(yStr, 10);
        const m = parseInt(mStr, 10);
        const list = byYearMonth[key];
        const sum = Number(
          list.reduce((acc, cur) => acc + cur.precipitation_mm, 0).toFixed(1)
        );
        const rainyDays = list.filter((d) => d.precipitation_mm >= 0.2).length;
        const maxDay = Math.max(...list.map((d) => d.precipitation_mm), 0);
        running = Number((running + sum).toFixed(1));
        const shortMonth = MONTH_NAMES_SPANISH[m - 1]?.slice(0, 3) || mStr;
        return {
          label: `${shortMonth} ${yStr.slice(2)}`,
          tooltipTitle: `${MONTH_NAMES_SPANISH[m - 1]} ${y}`,
          rainMm: sum,
          normalMm: GUEMES_CLIMATE_NORMALS[m]?.precip_mm ?? null,
          cumulativeMm: running,
          rainyDays,
          maxDayMm: Number(maxDay.toFixed(1)),
        };
      });
    }

    // Modo Diario: mostrar los últimos 60 días del rango seleccionado con lluvias visibles
    const slice = records.length > 60 ? records.slice(-60) : records;
    let running = 0;
    return slice.map((r) => {
      running = Number((running + r.precipitation_mm).toFixed(1));
      return {
        label: r.date.slice(5), // MM-DD
        tooltipTitle: r.date,
        rainMm: r.precipitation_mm,
        normalMm: null,
        cumulativeMm: running,
        rainyDays: r.precipitation_mm >= 0.2 ? 1 : 0,
        maxDayMm: r.precipitation_mm,
      };
    });
  }, [records, mode]);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || chartItems.length === 0) return;

    const width = containerRef.current.clientWidth || 820;
    const height = 310;
    const margin = { top: 24, right: 56, bottom: 48, left: 54 };
    const innerWidth = Math.max(200, width - margin.left - margin.right);
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    svg.attr('width', width).attr('height', height).attr('viewBox', `0 0 ${width} ${height}`);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(chartItems.map((d) => d.label))
      .range([0, innerWidth])
      .padding(0.24);

    const maxBarVal =
      d3.max(chartItems, (d) => Math.max(d.rainMm, d.normalMm ?? 0)) ?? 100;
    const yScale = d3
      .scaleLinear()
      .domain([0, Math.max(10, Math.ceil(maxBarVal * 1.15))])
      .nice()
      .range([innerHeight, 0]);

    const maxCumVal = d3.max(chartItems, (d) => d.cumulativeMm) ?? 100;
    const yCumScale = d3
      .scaleLinear()
      .domain([0, Math.max(10, Math.ceil(maxCumVal * 1.1))])
      .nice()
      .range([innerHeight, 0]);

    // Cuadrícula horizontal
    g.append('g')
      .call(
        d3
          .axisLeft(yScale)
          .ticks(5)
          .tickSize(-innerWidth)
          .tickFormat(() => '')
      )
      .selectAll('line')
      .attr('stroke', 'currentColor')
      .attr('stroke-opacity', 0.1)
      .attr('stroke-dasharray', '2,2');

    g.select('.domain').remove();

    // Eje X (mostrando etiquetas espaciadas si hay muchas barras)
    const tickStep = Math.max(1, Math.ceil(chartItems.length / 12));
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(
        chartItems.filter((_, i) => i % tickStep === 0).map((d) => d.label)
      );

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .selectAll('text')
      .attr('fill', 'currentColor')
      .attr('opacity', 0.75)
      .attr('transform', chartItems.length > 14 ? 'rotate(-25)' : null)
      .style('text-anchor', chartItems.length > 14 ? 'end' : 'middle');

    // Eje Y izquierdo (mm por barra)
    g.append('g')
      .call(d3.axisLeft(yScale).ticks(5))
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .selectAll('text')
      .attr('fill', 'currentColor')
      .attr('opacity', 0.75);

    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -40)
      .attr('x', -innerHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', 'currentColor')
      .attr('font-size', '10px')
      .attr('font-weight', '600')
      .text('Lluvia (mm)');

    // Eje Y derecho (Acumulado total mm)
    g.append('g')
      .attr('transform', `translate(${innerWidth},0)`)
      .call(d3.axisRight(yCumScale).ticks(5))
      .attr('font-size', '10px')
      .attr('font-family', 'JetBrains Mono, monospace')
      .selectAll('text')
      .attr('fill', '#0d9488');

    g.append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', innerWidth + 44)
      .attr('x', -innerHeight / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', '#0d9488')
      .attr('font-size', '10px')
      .attr('font-weight', '600')
      .text('Acumulado (mm)');

    // Barras de normal histórica (fondo translúcido si existe)
    if (mode !== 'daily') {
      g.selectAll('.normal-bar')
        .data(chartItems.filter((d) => d.normalMm !== null))
        .enter()
        .append('rect')
        .attr('class', 'normal-bar')
        .attr('x', (d) => xScale(d.label) ?? 0)
        .attr('y', (d) => yScale(d.normalMm || 0))
        .attr('width', xScale.bandwidth())
        .attr('height', (d) => innerHeight - yScale(d.normalMm || 0))
        .attr('fill', '#94a3b8')
        .attr('fill-opacity', 0.18)
        .attr('stroke', '#64748b')
        .attr('stroke-opacity', 0.35)
        .attr('stroke-dasharray', '2,2')
        .attr('rx', 3);
    }

    // Barras principales de lluvia observada
    g.selectAll('.rain-bar')
      .data(chartItems)
      .enter()
      .append('rect')
      .attr('class', 'rain-bar')
      .attr('x', (d) => (xScale(d.label) ?? 0) + xScale.bandwidth() * 0.12)
      .attr('y', (d) => yScale(d.rainMm))
      .attr('width', Math.max(3, xScale.bandwidth() * 0.76))
      .attr('height', (d) => Math.max(0, innerHeight - yScale(d.rainMm)))
      .attr('fill', (d) =>
        d.normalMm && d.rainMm > d.normalMm ? '#0284c7' : '#38bdf8'
      )
      .attr('rx', 3)
      .style('cursor', 'pointer')
      .on('mouseenter', function (_, d) {
        d3.select(this).attr('opacity', 0.8);
        setHovered(d);
      })
      .on('mouseleave', function () {
        d3.select(this).attr('opacity', 1);
        setHovered(null);
      });

    // Línea de lluvia acumulada del período
    const cumLine = d3
      .line<RainBarItem>()
      .x((d) => (xScale(d.label) ?? 0) + xScale.bandwidth() / 2)
      .y((d) => yCumScale(d.cumulativeMm))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(chartItems)
      .attr('fill', 'none')
      .attr('stroke', '#0d9488')
      .attr('stroke-width', 2.2)
      .attr('d', cumLine);

    g.selectAll('.cum-dot')
      .data(chartItems)
      .enter()
      .append('circle')
      .attr('cx', (d) => (xScale(d.label) ?? 0) + xScale.bandwidth() / 2)
      .attr('cy', (d) => yCumScale(d.cumulativeMm))
      .attr('r', chartItems.length > 30 ? 2 : 3.2)
      .attr('fill', '#0d9488')
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1)
      .style('pointer-events', 'none');
  }, [chartItems, mode]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
      {/* Encabezado y selector de agrupación */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <CloudRain className="w-5 h-5 text-sky-600" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-semibold shrink-0 self-start md:self-auto">
          <button
            onClick={() => setMode('monthly')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'monthly'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Mensual vs Normal
          </button>
          <button
            onClick={() => setMode('annual')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'annual'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Acumulado Anual
          </button>
          <button
            onClick={() => setMode('daily')}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'daily'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Serie Diaria (60d)
          </button>
        </div>
      </div>

      {/* KPIs rápidos pluviométricos */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 text-[11px]">
            <Droplets className="w-3.5 h-3.5 text-sky-600" />
            Lluvia Acumulada
          </span>
          <div className="text-lg font-bold font-mono tabular-nums text-sky-600 dark:text-sky-400 mt-0.5">
            {stats.totalMm} mm
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 text-[11px]">
            <Calendar className="w-3.5 h-3.5 text-teal-600" />
            Días con Precipitación
          </span>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
            {stats.rainyDays} días
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1 text-[11px]">
            <BarChart3 className="w-3.5 h-3.5 text-indigo-500" />
            Máxima Diaria (24h)
          </span>
          <div className="text-lg font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
            {stats.maxDayMm} mm
            <span className="text-[10px] text-slate-400 font-normal ml-1.5">
              ({stats.maxDayDate})
            </span>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
          <span className="text-slate-500 dark:text-slate-400 text-[11px] block">
            Promedio Mensual
          </span>
          <div className="text-lg font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {stats.avgAnnualOrMonthMm} mm/mes
          </div>
        </div>
      </div>

      {/* Lienzo D3.js */}
      <div className="relative w-full" ref={containerRef}>
        {hovered && (
          <div className="absolute top-2 right-16 z-10 bg-slate-900/95 text-white border border-slate-700 rounded-lg p-2.5 text-xs font-mono shadow-xl pointer-events-none space-y-1">
            <div className="font-sans font-bold text-sky-400 border-b border-slate-700 pb-1">
              {hovered.tooltipTitle}
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Lluvia caída:</span>
              <span className="font-bold text-sky-300">{hovered.rainMm} mm</span>
            </div>
            {hovered.normalMm !== null && (
              <div className="flex justify-between gap-4">
                <span className="text-slate-400">Normal Histórica:</span>
                <span>{hovered.normalMm} mm</span>
              </div>
            )}
            <div className="flex justify-between gap-4">
              <span className="text-slate-400">Acumulado:</span>
              <span className="text-teal-300 font-bold">{hovered.cumulativeMm} mm</span>
            </div>
            {mode !== 'daily' && (
              <div className="flex justify-between gap-4 text-[11px] pt-1 border-t border-slate-800">
                <span className="text-slate-400">Días c/ lluvia:</span>
                <span>{hovered.rainyDays} d (Máx {hovered.maxDayMm} mm)</span>
              </div>
            )}
          </div>
        )}

        <svg
          ref={svgRef}
          className="w-full text-slate-700 dark:text-slate-200 overflow-visible"
        />
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center justify-center gap-6 pt-2 text-xs text-slate-600 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-sky-500" />
          <span>Lluvia Registrada (mm)</span>
        </div>
        {mode !== 'daily' && (
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-slate-400/30 border border-dashed border-slate-500" />
            <span>Normal Histórica (1991-2020)</span>
          </div>
        )}
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-0.5 bg-teal-600" />
          <span>Curva de Precipitación Acumulada (mm)</span>
        </div>
      </div>
    </div>
  );
};
