/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Proyecto Estación Meteorológica Colegio 5085 - Laboratorio
 * Simulador Atmosférico Pro: Modelado Físico en Tiempo Real de Fenómenos Meteorológicos
 * Integrado con motor visual Canvas 2D (nubes, lluvia, granizo, nieve, niebla y relámpagos)
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  CloudLightning,
  Sun,
  CloudRain,
  Snowflake,
  CloudFog,
  SlidersHorizontal,
  Thermometer,
  Droplets,
  Gauge,
  Wind,
  ArrowUpDown,
  Radio,
  Zap,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  EyeOff,
  CloudSun,
} from 'lucide-react';

interface SimPreset {
  key: string;
  label: string;
  temp: number;
  humidity: number;
  pressure: number;
  rain: number;
  wind: number;
  cape: number;
}

const PRESETS: SimPreset[] = [
  { key: 'sunny', label: 'Despejado', temp: 26, humidity: 40, pressure: 1024, rain: 0, wind: 10, cape: 150 },
  { key: 'rain', label: 'Lluvia Moderada', temp: 16, humidity: 92, pressure: 998, rain: 18, wind: 35, cape: 600 },
  { key: 'hailstorm', label: 'Tormenta y Granizo', temp: 24, humidity: 88, pressure: 982, rain: 65, wind: 85, cape: 3400 },
  { key: 'snow', label: 'Nevada', temp: -3, humidity: 90, pressure: 1002, rain: 12, wind: 25, cape: 100 },
  { key: 'fog', label: 'Niebla Densa', temp: 9, humidity: 99, pressure: 1018, rain: 0, wind: 4, cape: 50 },
];

export const AtmosphericProSimulator: React.FC = () => {
  const [temp, setTemp] = useState<number>(22);
  const [humidity, setHumidity] = useState<number>(55);
  const [pressure, setPressure] = useState<number>(1013);
  const [rain, setRain] = useState<number>(0);
  const [wind, setWind] = useState<number>(15);
  const [cape, setCape] = useState<number>(400);
  const [activePreset, setActivePreset] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Cálculo físico meteorológico idéntico al modelo del simulador
  const physics = useMemo(() => {
    const T = temp;
    const RH = humidity;
    const P = pressure;
    const R = rain;
    const W = wind;
    const CAPE = cape;

    // 1. Punto de Rocío (Fórmula de Magnus-Tetens)
    const a = 17.27;
    const b = 237.7;
    const alpha = (a * T) / (b + T) + Math.log(RH / 100);
    const dewPoint = (b * alpha) / (a - alpha);

    // 2. Altura estimada de la base de nubes (LCL)
    const cloudBase = Math.max(0, Math.round((T - dewPoint) * 125));

    // 3. Sensación Térmica (Wind Chill / Heat Index simplificado)
    let feelsLike = T;
    if (T <= 10 && W > 5) {
      feelsLike =
        13.12 +
        0.6215 * T -
        11.37 * Math.pow(W, 0.16) +
        0.3965 * T * Math.pow(W, 0.16);
    } else if (T >= 27 && RH >= 40) {
      feelsLike =
        T +
        0.33 * ((RH / 100) * 6.105 * Math.exp((17.27 * T) / (237.7 + T))) -
        0.7 * (W / 3.6) -
        4.0;
    }

    // 4. Factores físicos y probabilidades de fenómenos
    const lowPressureFactor = Math.max(0, Math.min(1, (1020 - P) / 55));
    const humidityFactor = Math.max(0, (RH - 45) / 55);
    const rainInputFactor = Math.min(1, R / 30);

    // Probabilidad de lluvia
    let probRain = 0;
    if (T > 0) {
      probRain = humidityFactor * 50 + lowPressureFactor * 35 + rainInputFactor * 40;
      if (R > 0) probRain = Math.max(probRain, 65 + Math.min(35, R));
    } else {
      probRain = Math.max(0, (T + 3) / 3) * 30 * humidityFactor;
    }
    probRain = Math.min(100, Math.max(0, Math.round(probRain)));

    // Probabilidad de nieve
    let probSnow = 0;
    if (T <= 2.5) {
      const coldFactor = Math.min(1, (2.5 - T) / 5);
      probSnow =
        coldFactor * (humidityFactor * 55 + lowPressureFactor * 30 + rainInputFactor * 40);
      if (R > 0 && T <= 0) probSnow = Math.max(probSnow, 75);
    }
    probSnow = Math.min(100, Math.max(0, Math.round(probSnow)));

    // Probabilidad de tormenta eléctrica
    const capeFactor = Math.min(1, CAPE / 2500);
    let probStorm = capeFactor * 60 + lowPressureFactor * 25 + humidityFactor * 15;
    if (CAPE < 500) probStorm *= 0.2;
    probStorm = Math.min(100, Math.max(0, Math.round(probStorm)));

    // Probabilidad de granizo
    let probHail = 0;
    if (CAPE > 1200 && T > 5 && T < 36) {
      const hailCape = Math.min(1, (CAPE - 1200) / 2200);
      probHail =
        hailCape * 65 + lowPressureFactor * 20 + Math.min(1, W / 80) * 15;
    }
    probHail = Math.min(100, Math.max(0, Math.round(probHail)));

    // Probabilidad de niebla
    let probFog = 0;
    const spread = T - dewPoint;
    if (spread < 3.5 && W < 25) {
      probFog = ((3.5 - spread) / 3.5) * 85 * ((25 - W) / 25);
    }
    probFog = Math.min(100, Math.max(0, Math.round(probFog)));

    const cloudDensity = Math.min(
      1,
      (RH / 100) * 0.7 + ((1020 - P) / 60) * 0.5
    );

    // Diagnóstico dominante y paleta del cielo
    let conditionTitle = 'Cielo Despejado y Estable';
    let conditionDesc =
      'Predominio anticiclónico con aire seco y buena visibilidad atmosférica.';
    let conditionIcon: 'hail' | 'storm' | 'snow' | 'rain' | 'fog' | 'cloudy' | 'sunny' =
      'sunny';
    let skyColorTop = '#0369a1';
    let skyColorBottom = '#38bdf8';

    if (probHail >= 55) {
      conditionTitle = 'Tormenta Severa con Granizo';
      conditionDesc =
        'Corrientes ascendentes intensas (CAPE alto) congelan gotas en altura generando precipitación sólida.';
      conditionIcon = 'hail';
      skyColorTop = '#1e1b4b';
      skyColorBottom = '#312e81';
    } else if (probStorm >= 60) {
      conditionTitle = 'Tormenta Eléctrica Activa';
      conditionDesc =
        'Fuerte inestabilidad convectiva y baja presión generando cumulonimbos y descargas.';
      conditionIcon = 'storm';
      skyColorTop = '#0f172a';
      skyColorBottom = '#334155';
    } else if (probSnow >= 55) {
      conditionTitle = 'Precipitación Nival / Nevada';
      conditionDesc =
        'Temperaturas bajo cero con alta saturación permiten la cristalización de vapor en nieve.';
      conditionIcon = 'snow';
      skyColorTop = '#1e293b';
      skyColorBottom = '#475569';
    } else if (probRain >= 55 || R > 5) {
      conditionTitle = R > 30 ? 'Lluvia Torrencial' : 'Lluvia Activa';
      conditionDesc =
        'Condensación sostenida por baja presión y alta humedad relativa en superficie.';
      conditionIcon = 'rain';
      skyColorTop = '#0f172a';
      skyColorBottom = '#1e3a8a';
    } else if (probFog >= 60) {
      conditionTitle = 'Niebla Densa y Baja Visibilidad';
      conditionDesc =
        'El aire está saturado cerca del suelo con viento en calma; temperatura iguala al punto de rocío.';
      conditionIcon = 'fog';
      skyColorTop = '#334155';
      skyColorBottom = '#64748b';
    } else if (RH > 75 || P < 1005) {
      conditionTitle = 'Cielo Nublado e Inestable';
      conditionDesc =
        'Acumulación nubosa moderada. Posibles precipitaciones aisladas si desciende la temperatura.';
      conditionIcon = 'cloudy';
      skyColorTop = '#1e293b';
      skyColorBottom = '#0284c7';
    }

    // Sistema de alertas
    let alertLevel: 'red' | 'yellow' | 'fog' | 'green' = 'green';
    let alertTitle = 'Sin alertas meteorológicas';
    let alertMsg = 'Condiciones estables y seguras para actividades al aire libre.';

    if (probHail >= 60 || R >= 50 || W >= 90) {
      alertLevel = 'red';
      alertTitle = 'ALERTA ROJA: Fenómeno Severo';
      alertMsg =
        'Riesgo alto de granizo dañino, ráfagas destructivas o inundaciones repentinas.';
    } else if (
      probStorm >= 55 ||
      R >= 20 ||
      W >= 60 ||
      T >= 38 ||
      T <= -5
    ) {
      alertLevel = 'yellow';
      alertTitle = 'AVISO AMARILLO: Precaución';
      alertMsg =
        'Condiciones adversas por viento fuerte, tormenta, lluvia intensa o temperatura extrema.';
    } else if (probFog >= 65) {
      alertLevel = 'fog';
      alertTitle = 'AVISO DE VISIBILIDAD REDUCIDA';
      alertMsg =
        'Niebla espesa en superficie. Precaución en rutas y desplazamientos.';
    }

    return {
      dewPoint,
      cloudBase,
      feelsLike,
      probs: {
        rain: probRain,
        hail: probHail,
        storm: probStorm,
        snow: probSnow,
        fog: probFog,
      },
      cloudDensity,
      conditionTitle,
      conditionDesc,
      conditionIcon,
      skyColorTop,
      skyColorBottom,
      alertLevel,
      alertTitle,
      alertMsg,
    };
  }, [temp, humidity, pressure, rain, wind, cape]);

  // Ref con estado vivo para animación Canvas 2D fluida a 60fps
  const simRef = useRef({
    wind,
    rain,
    probs: physics.probs,
    skyColorTop: physics.skyColorTop,
    skyColorBottom: physics.skyColorBottom,
    cloudDensity: physics.cloudDensity,
  });

  useEffect(() => {
    simRef.current = {
      wind,
      rain,
      probs: physics.probs,
      skyColorTop: physics.skyColorTop,
      skyColorBottom: physics.skyColorBottom,
      cloudDensity: physics.cloudDensity,
    };
  }, [wind, rain, physics]);

  // Motor de renderizado Canvas 2D
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = container.clientWidth || 960);
    let height = (canvas.height = container.clientHeight || 680);

    const resizeObserver = new ResizeObserver(() => {
      if (!canvas || !container) return;
      width = canvas.width = container.clientWidth || 960;
      height = canvas.height = container.clientHeight || 680;
    });
    resizeObserver.observe(container);

    const clouds = Array.from({ length: 12 }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.38),
      radius: 80 + Math.random() * 140,
      speed: 0.2 + Math.random() * 0.5,
    }));

    const particles = Array.from({ length: 250 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      speedY: 4 + Math.random() * 8,
      length: 10 + Math.random() * 15,
      size: 2 + Math.random() * 3,
    }));

    let lightningAlpha = 0;
    let animId = 0;

    const animate = () => {
      const s = simRef.current;

      // Fondo degradado del cielo
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, s.skyColorTop);
      grad.addColorStop(1, s.skyColorBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Destello de relámpago si hay alta probabilidad de tormenta
      if (s.probs.storm > 55 && Math.random() < 0.008) {
        lightningAlpha = 0.65;
      }
      if (lightningAlpha > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${lightningAlpha})`;
        ctx.fillRect(0, 0, width, height);
        lightningAlpha *= 0.85;
        if (lightningAlpha < 0.02) lightningAlpha = 0;
      }

      // Dibujar Nubes
      const cloudAlpha = Math.min(0.65, s.cloudDensity * 0.75);
      if (cloudAlpha > 0.05) {
        clouds.forEach((c) => {
          c.x += c.speed + s.wind * 0.03;
          if (c.x - c.radius > width) c.x = -c.radius;

          const cGrad = ctx.createRadialGradient(
            c.x,
            c.y,
            c.radius * 0.1,
            c.x,
            c.y,
            c.radius
          );
          const shade = s.probs.storm > 50 ? '30, 41, 59' : '226, 232, 240';
          cGrad.addColorStop(0, `rgba(${shade}, ${cloudAlpha})`);
          cGrad.addColorStop(1, `rgba(${shade}, 0)`);

          ctx.fillStyle = cGrad;
          ctx.beginPath();
          ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Tipo y cantidad de partículas activas
      const isHail = s.probs.hail >= 50;
      const isSnow = s.probs.snow >= 50 && !isHail;
      const isRain =
        (s.probs.rain >= 45 || s.rain > 2) && !isSnow && !isHail;

      let activeCount = 0;
      if (isHail || isRain || isSnow) {
        activeCount = Math.min(
          250,
          Math.max(40, Math.round(s.rain * 2.2 + 50))
        );
      }

      const windOffset = s.wind * 0.12;

      for (let i = 0; i < activeCount; i++) {
        const p = particles[i];

        if (isHail) {
          p.y += p.speedY * 1.6;
          p.x += windOffset * 0.8;
          ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (isSnow) {
          p.y += p.speedY * 0.25;
          p.x += Math.sin(p.y * 0.02) + windOffset * 0.4;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (isRain) {
          p.y += p.speedY * 1.5;
          p.x += windOffset;
          ctx.strokeStyle = 'rgba(147, 197, 253, 0.6)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + windOffset * 1.5, p.y + p.length);
          ctx.stroke();
        }

        if (p.y > height) {
          p.y = -20;
          p.x = Math.random() * width;
        }
        if (p.x > width) p.x = 0;
        if (p.x < 0) p.x = width;
      }

      // Capa de niebla si la probabilidad es alta
      if (s.probs.fog > 40) {
        const fogOpacity = (s.probs.fog - 40) / 100;
        ctx.fillStyle = `rgba(203, 213, 225, ${fogOpacity * 0.45})`;
        ctx.fillRect(0, 0, width, height);
      }

      animId = requestAnimationFrame(animate);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
    };
  }, []);

  const applyPreset = (p: SimPreset) => {
    setTemp(p.temp);
    setHumidity(p.humidity);
    setPressure(p.pressure);
    setRain(p.rain);
    setWind(p.wind);
    setCape(p.cape);
    setActivePreset(p.key);
  };

  const renderConditionIcon = () => {
    switch (physics.conditionIcon) {
      case 'hail':
        return <CloudLightning className="w-9 h-9 text-purple-300" />;
      case 'storm':
        return <CloudLightning className="w-9 h-9 text-amber-300" />;
      case 'snow':
        return <Snowflake className="w-9 h-9 text-cyan-200" />;
      case 'rain':
        return <CloudRain className="w-9 h-9 text-blue-300" />;
      case 'fog':
        return <CloudFog className="w-9 h-9 text-slate-300" />;
      case 'cloudy':
        return <CloudSun className="w-9 h-9 text-sky-300" />;
      default:
        return <Sun className="w-9 h-9 text-amber-400" />;
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative overflow-hidden rounded-2xl bg-slate-950 text-slate-100 border border-slate-800 shadow-xl"
    >
      {/* Lienzo de simulación atmosférica de fondo */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
      />

      {/* Contenedor Principal */}
      <div className="relative z-10 flex flex-col p-4 sm:p-6 gap-6">
        {/* Header del Simulador */}
        <header className="bg-slate-900/75 backdrop-blur-md border border-white/15 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-sky-500/20 rounded-xl border border-sky-400/30 text-sky-400 shrink-0">
              <CloudLightning className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Simulador Atmosférico Pro
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Modelado físico en tiempo real de fenómenos meteorológicos
              </p>
            </div>
          </div>

          {/* Presets rápidos */}
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => {
              const isSelected = activePreset === preset.key;
              const styleMap: Record<string, string> = {
                sunny:
                  'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/30',
                rain: 'bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border-blue-500/30',
                hailstorm:
                  'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border-purple-500/30',
                snow: 'bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border-cyan-500/30',
                fog: 'bg-slate-500/25 hover:bg-slate-500/35 text-slate-200 border-slate-400/30',
              };
              const iconMap: Record<string, React.ReactNode> = {
                sunny: <Sun className="w-3.5 h-3.5" />,
                rain: <CloudRain className="w-3.5 h-3.5" />,
                hailstorm: <CloudLightning className="w-3.5 h-3.5" />,
                snow: <Snowflake className="w-3.5 h-3.5" />,
                fog: <CloudFog className="w-3.5 h-3.5" />,
              };
              return (
                <button
                  key={preset.key}
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    styleMap[preset.key]
                  } ${isSelected ? 'ring-2 ring-white/40' : ''}`}
                >
                  {iconMap[preset.key]}
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Grid Principal: Controles (Izquierda) y Resultados/Diagnóstico (Derecha) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Panel de Parámetros (7 columnas) */}
          <section className="lg:col-span-7 bg-slate-900/75 backdrop-blur-md border border-white/15 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-6">
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-sky-400" />
                <span>Variables Atmosféricas</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Temperatura Superficial */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <Thermometer className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>Temperatura Superficial</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-rose-400 bg-rose-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {temp} °C
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={45}
                    step={0.5}
                    value={temp}
                    onChange={(e) => {
                      setActivePreset('');
                      setTemp(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>-15°C (Gélido)</span>
                    <span>15°C</span>
                    <span>45°C (Extremo)</span>
                  </div>
                </div>

                {/* Humedad Relativa */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <Droplets className="w-4 h-4 text-sky-400 shrink-0" />
                      <span>Humedad Relativa</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-sky-400 bg-sky-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {humidity} %
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={1}
                    value={humidity}
                    onChange={(e) => {
                      setActivePreset('');
                      setHumidity(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>10% (Seco)</span>
                    <span>55%</span>
                    <span>100% (Saturado)</span>
                  </div>
                </div>

                {/* Presión Atmosférica */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <Gauge className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Presión Atmosférica</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {pressure} hPa
                    </span>
                  </div>
                  <input
                    type="range"
                    min={950}
                    max={1050}
                    step={1}
                    value={pressure}
                    onChange={(e) => {
                      setActivePreset('');
                      setPressure(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>950 (Borrasca)</span>
                    <span>1013 (Normal)</span>
                    <span>1050 (Anticiclón)</span>
                  </div>
                </div>

                {/* Tasa Precipitación */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <CloudRain className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span>Tasa Precipitación (mm/h)</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-indigo-300 bg-indigo-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {rain} mm/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={rain}
                    onChange={(e) => {
                      setActivePreset('');
                      setRain(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>0 mm (Nula)</span>
                    <span>25 mm (Fuerte)</span>
                    <span>100 mm (Torrencial)</span>
                  </div>
                </div>

                {/* Velocidad del Viento */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <Wind className="w-4 h-4 text-teal-400 shrink-0" />
                      <span>Velocidad del Viento</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-teal-300 bg-teal-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {wind} km/h
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={140}
                    step={1}
                    value={wind}
                    onChange={(e) => {
                      setActivePreset('');
                      setWind(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>0 km/h (Calma)</span>
                    <span>60 km/h</span>
                    <span>140 km/h (Huracán)</span>
                  </div>
                </div>

                {/* Inestabilidad CAPE */}
                <div className="bg-slate-950/65 p-4 rounded-xl border border-slate-800">
                  <div className="flex justify-between items-center mb-2 gap-2">
                    <label className="text-xs sm:text-sm font-medium text-slate-200 flex items-center gap-1.5">
                      <ArrowUpDown className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Inestabilidad (CAPE)</span>
                    </label>
                    <span className="text-xs sm:text-sm font-bold font-mono tabular-nums text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded-md whitespace-nowrap">
                      {cape} J/kg
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4000}
                    step={50}
                    value={cape}
                    onChange={(e) => {
                      setActivePreset('');
                      setCape(parseFloat(e.target.value));
                    }}
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1 font-mono">
                    <span>0 (Estable)</span>
                    <span>2000 (Convectivo)</span>
                    <span>4000 (Severo)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Índices Calculados Automáticamente */}
            <div className="bg-slate-950/80 rounded-xl p-4 border border-slate-800 grid grid-cols-3 gap-3 text-center">
              <div>
                <p className="text-[11px] text-slate-400 uppercase tracking-wider">
                  Punto de Rocío
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-sky-300 mt-0.5">
                  {physics.dewPoint.toFixed(1)} °C
                </p>
              </div>
              <div className="border-x border-slate-800">
                <p className="text-[11px] text-slate-400 uppercase tracking-wider">
                  Sensación Térmica
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                  {physics.feelsLike.toFixed(1)} °C
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400 uppercase tracking-wider">
                  Base de Nubes
                </p>
                <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-100 mt-0.5">
                  {physics.cloudBase.toLocaleString('es-AR')} m
                </p>
              </div>
            </div>
          </section>

          {/* Panel de Diagnóstico y Probabilidades (5 columnas) */}
          <section className="lg:col-span-5 bg-slate-900/75 backdrop-blur-md border border-white/15 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col justify-between gap-6">
            {/* Estado Dominante Actual */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Radio className="w-5 h-5 text-sky-400" />
                <span>Diagnóstico Meteorológico</span>
              </h3>

              <div className="p-5 rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/10 border border-sky-400/30 flex items-center gap-4 transition-all duration-300">
                <div className="w-16 h-16 rounded-2xl bg-sky-500/20 flex items-center justify-center shrink-0">
                  {renderConditionIcon()}
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    Condición Predominante
                  </span>
                  <h4 className="text-lg sm:text-xl font-bold text-white leading-tight mt-0.5">
                    {physics.conditionTitle}
                  </h4>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {physics.conditionDesc}
                  </p>
                </div>
              </div>
            </div>

            {/* Barras de Probabilidad de Fenómenos */}
            <div className="space-y-4">
              <h4 className="text-xs sm:text-sm font-semibold text-slate-300 uppercase tracking-wider">
                Probabilidad de Fenómenos
              </h4>

              {/* Lluvia */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-blue-300 flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5" /> Lluvia
                  </span>
                  <span className="font-bold font-mono tabular-nums text-blue-300">
                    {physics.probs.rain}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-blue-500 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${physics.probs.rain}%` }}
                  />
                </div>
              </div>

              {/* Granizo */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-purple-300 flex items-center gap-1.5">
                    <CloudLightning className="w-3.5 h-3.5" /> Granizo
                  </span>
                  <span className="font-bold font-mono tabular-nums text-purple-300">
                    {physics.probs.hail}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-purple-500 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${physics.probs.hail}%` }}
                  />
                </div>
              </div>

              {/* Tormenta Eléctrica */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-amber-300 flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" /> Tormenta Eléctrica
                  </span>
                  <span className="font-bold font-mono tabular-nums text-amber-300">
                    {physics.probs.storm}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-amber-400 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${physics.probs.storm}%` }}
                  />
                </div>
              </div>

              {/* Nieve / Helada */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-cyan-200 flex items-center gap-1.5">
                    <Snowflake className="w-3.5 h-3.5" /> Nieve / Helada
                  </span>
                  <span className="font-bold font-mono tabular-nums text-cyan-200">
                    {physics.probs.snow}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-cyan-300 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${physics.probs.snow}%` }}
                  />
                </div>
              </div>

              {/* Niebla Densa */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-300 flex items-center gap-1.5">
                    <CloudFog className="w-3.5 h-3.5" /> Niebla Densa
                  </span>
                  <span className="font-bold font-mono tabular-nums text-slate-300">
                    {physics.probs.fog}%
                  </span>
                </div>
                <div className="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-slate-400 h-2.5 rounded-full transition-all duration-300"
                    style={{ width: `${physics.probs.fog}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Alerta Meteorológica Dinámica */}
            <div
              className={`p-3.5 rounded-xl border flex items-start gap-3 text-xs ${
                physics.alertLevel === 'red'
                  ? 'bg-rose-500/20 border-rose-500/40'
                  : physics.alertLevel === 'yellow'
                  ? 'bg-amber-500/20 border-amber-500/40'
                  : physics.alertLevel === 'fog'
                  ? 'bg-sky-500/20 border-sky-500/40'
                  : 'bg-emerald-500/15 border-emerald-500/35'
              }`}
            >
              {physics.alertLevel === 'red' && (
                <AlertOctagon className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              )}
              {physics.alertLevel === 'yellow' && (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              )}
              {physics.alertLevel === 'fog' && (
                <EyeOff className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              )}
              {physics.alertLevel === 'green' && (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div>
                <span
                  className={`font-bold block ${
                    physics.alertLevel === 'red'
                      ? 'text-rose-300'
                      : physics.alertLevel === 'yellow'
                      ? 'text-amber-300'
                      : physics.alertLevel === 'fog'
                      ? 'text-sky-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {physics.alertTitle}
                </span>
                <span className="text-slate-200">{physics.alertMsg}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
