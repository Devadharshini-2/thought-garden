"use client";
import { Account } from "./Owner";
import {supabase} from "../lib/supabase";
import type { User } from "@supabase/supabase-js";

import React, { useEffect, useMemo, useState } from "react";
import { WeatherMode } from "../types/garden";

function Cloud({ className = "", isNight = false }: { className?: string; isNight?: boolean }) {
  const fill = isNight ? "bg-[#7986CB]/60" : "bg-white";
  return (
    <div className={`absolute w-28 h-10 pointer-events-none animate-cloud-slow transition-opacity ${className}`}>
      <div className={`absolute bottom-0 left-3 w-22 h-7 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-3 left-5 w-10 h-10 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-2 left-12 w-9 h-9 ${fill} border-2 border-black rounded-full`} />
      <div className={`absolute bottom-[2px] left-4 w-20 h-6 ${fill} rounded-full`} />
      <div className={`absolute bottom-3 left-6 w-8 h-8 ${fill} rounded-full`} />
      <div className={`absolute bottom-2 left-13 w-7 h-7 ${fill} rounded-full`} />
    </div>
  );
}

function Sunflower({ className = "" }: { className?: string }) {
  const petals = [0, 30, 60, 90, 120, 150];
  return (
    <div className={`absolute flex flex-col items-center pointer-events-none animate-sunflower-sway ${className}`}>
      <div className="relative w-14 h-14 flex items-center justify-center">
        {petals.map((deg) => (
          <div key={deg} style={{ transform: `rotate(${deg}deg)` }} className="absolute w-4 h-14 bg-[#F6C344] border-2 border-black rounded-full" />
        ))}
        <div className="relative z-10 w-6 h-6 bg-[#5C3A21] border-2 border-black rounded-full" />
      </div>
      <div className="relative w-2 h-14 bg-[#5E8C4A] border-x-2 border-black -mt-1">
        <div className="absolute top-4 -left-4 w-4 h-2.5 bg-[#76A85E] border-2 border-black rounded-full -rotate-25" />
        <div className="absolute top-7 -right-4 w-4 h-2.5 bg-[#76A85E] border-2 border-black rounded-full rotate-25" />
      </div>
    </div>
  );
}

const FIREFLY_SPOTS = [
  { left: "8%", bottom: "18%", delay: "0s", duration: "6.5s" },
  { left: "16%", bottom: "32%", delay: "1.4s", duration: "8s" },
  { left: "24%", bottom: "14%", delay: "2.7s", duration: "7.2s" },
  { left: "34%", bottom: "26%", delay: "0.8s", duration: "6.8s" },
  { left: "66%", bottom: "24%", delay: "1.9s", duration: "7.6s" },
  { left: "75%", bottom: "15%", delay: "3.1s", duration: "6.4s" },
  { left: "84%", bottom: "30%", delay: "0.5s", duration: "8.2s" },
  { left: "91%", bottom: "20%", delay: "2.2s", duration: "7s" },
  { left: "12%", bottom: "48%", delay: "3.6s", duration: "7.8s" },
  { left: "88%", bottom: "46%", delay: "1.1s", duration: "6.9s" },
  { left: "45%", bottom: "12%", delay: "2.9s", duration: "7.4s" },
  { left: "55%", bottom: "13%", delay: "0.3s", duration: "6.7s" },
];

const STAR_SPOTS = [
  { left: "10%", top: "12%", delay: "0.2s" },
  { left: "22%", top: "8%", delay: "1.5s" },
  { left: "38%", top: "14%", delay: "2.4s" },
  { left: "52%", top: "7%", delay: "0.9s" },
  { left: "68%", top: "11%", delay: "1.8s" },
  { left: "82%", top: "9%", delay: "2.9s" },
  { left: "92%", top: "16%", delay: "0.6s" },
  { left: "15%", top: "24%", delay: "2.1s" },
  { left: "86%", top: "25%", delay: "1.2s" },
];

const RAIN_DROPS = Array.from({ length: 24 }, (_, i) => ({
  left: `${(i * 4.2 + 2) % 98}%`,
  delay: `${(i * 0.17) % 1.4}s`,
  duration: `${1.05 + (i % 4) * 0.15}s`,
}));

interface GardenBackgroundProps {
  user:User;
  isExtracting: boolean;
  thoughtsCount: number;
}

export function GardenBackground({ user,isExtracting, thoughtsCount }: GardenBackgroundProps) {
  const [weatherMode, setWeatherMode] = useState<WeatherMode>("auto");
  useEffect(()=>{
    let current=true;
    void supabase.from("garden_settings").select("weather").eq("user_id",user.id).maybeSingle().then(({data})=>{
      if(current && data?.weather) setWeatherMode(data.weather);
    });
    return ()=>{current=false};
  },[user.id]);
  const [currentHour, setCurrentHour] = useState<number>(12);

  useEffect(() => {
    const syncHour = () => setCurrentHour(new Date().getHours());
    syncHour();
    const timer = setInterval(syncHour, 60000);
    return () => clearInterval(timer);
  }, []);

  const effectiveWeather: Exclude<WeatherMode, "auto"> = useMemo(() => {
    if (weatherMode !== "auto") return weatherMode;
    if (isExtracting) return "rainy";
    if (currentHour >= 20 || currentHour < 5) return "night";
    if (currentHour >= 16 && currentHour < 20) return "golden";
    return "sunny";
  }, [weatherMode, isExtracting, currentHour]);

  const cycleWeatherMode = () => {
    const order: WeatherMode[] = ["auto", "sunny", "golden", "rainy", "night"];
    const weather=order[(order.indexOf(weatherMode) + 1) % order.length];
    setWeatherMode(weather);
    void supabase.from("garden_settings").upsert({user_id:user.id,weather}).then(({error})=>{if(error)alert("Theme changed for this visit only.")});
  };

  const skyGradientClass =
    effectiveWeather === "night"
      ? "from-[#1B2244] via-[#2F3A6E] to-[#4A538A]"
      : effectiveWeather === "golden"
      ? "from-[#F6C6D8] via-[#FCE1BD] to-[#E6D7F5]"
      : effectiveWeather === "rainy"
      ? "from-[#9FB5D6] via-[#B8C7DF] to-[#CFD8EA]"
      : "from-[#B9D0F6] via-[#D3D8F8] to-[#E5E0FA]";

  const grassColorClass =
    effectiveWeather === "night"
      ? "bg-[#5D7A52]"
      : effectiveWeather === "golden"
      ? "bg-[#9EC27E]"
      : "bg-[#A8CC8C]";

  const activeFireflies = useMemo(() => {
    const count =
      effectiveWeather === "night"
        ? Math.min(FIREFLY_SPOTS.length, Math.max(4, thoughtsCount))
        : effectiveWeather === "golden"
        ? Math.min(5, Math.max(2, Math.floor(thoughtsCount / 2)))
        : 0;
    return FIREFLY_SPOTS.slice(0, count);
  }, [effectiveWeather, thoughtsCount]);

  const weatherBadgeLabel =
    weatherMode === "auto"
      ? effectiveWeather === "night"
        ? "🌙 auto • firefly night"
        : effectiveWeather === "golden"
        ? "🌅 auto • golden hour"
        : effectiveWeather === "rainy"
        ? "🌧️ auto • gentle rain"
        : "☀️ auto • sunny meadow"
      : weatherMode === "night"
      ? "🌙 firefly night"
      : weatherMode === "golden"
      ? "🌅 golden hour"
      : weatherMode === "rainy"
      ? "🌧️ gentle rain"
      : "☀️ sunny meadow";

  return {
    skyGradientClass,
    grassColorClass,
    overlay: (
      <>
        <div className="relative px-4 pt-3 z-30 flex flex-wrap justify-end items-center gap-3">
          <button
            type="button"
            onClick={cycleWeatherMode}
            title="Click to switch garden sky & fireflies"
            className="px-3 py-1 rounded-full border-2 border-black bg-[#FFFDF7]/90 shadow-[2px_2px_0px_#000] font-mono text-[11px] font-bold text-[#1F1A17] hover:bg-[#F6C344] transition-colors cursor-pointer"
          >
            {weatherBadgeLabel}
          </button>
          <Account user={user}/>
        </div>

        {effectiveWeather === "night" &&
          STAR_SPOTS.map((star, idx) => (
            <div
              key={idx}
              style={{ left: star.left, top: star.top, animationDelay: star.delay }}
              className="absolute w-1.5 h-1.5 rounded-full bg-[#FFF7C2] shadow-[0_0_8px_#FFF7C2] pointer-events-none animate-star"
            />
          ))}

        {effectiveWeather === "rainy" &&
          RAIN_DROPS.map((drop, idx) => (
            <div
              key={idx}
              style={{ left: drop.left, animationDelay: drop.delay, animationDuration: drop.duration }}
              className="absolute top-0 w-[2px] h-5 rounded-full bg-white/60 pointer-events-none animate-rain"
            />
          ))}

        {activeFireflies.map((fly, idx) => (
          <div
            key={idx}
            style={{ left: fly.left, bottom: fly.bottom, animationDelay: fly.delay, animationDuration: fly.duration }}
            className="absolute z-20 w-2.5 h-2.5 rounded-full bg-[#FFE869] border border-[#F6C344] shadow-[0_0_12px_4px_rgba(255,232,105,0.85)] pointer-events-none animate-firefly"
          />
        ))}

        <Cloud isNight={effectiveWeather === "night"} className="top-8 left-12 scale-95 opacity-95" />
        <Cloud isNight={effectiveWeather === "night"} className="top-32 left-4 scale-75 opacity-85 animate-cloud-slower" />
        <Cloud isNight={effectiveWeather === "night"} className="top-12 right-14 scale-110 opacity-95" />
        <Cloud isNight={effectiveWeather === "night"} className="top-36 right-6 scale-80 opacity-90 animate-cloud-slower" />
        <Cloud isNight={effectiveWeather === "night"} className="top-64 right-24 scale-75 opacity-80" />
      </>
    ),
    meadow: (
      <div className={`relative w-full h-14 ${grassColorClass} transition-colors duration-1000 border-t-2 border-black z-20`}>
        <Sunflower className="-top-24 left-6 sm:left-14 scale-100" />
        <Sunflower className="-top-20 left-22 sm:left-32 scale-75 [animation-delay:1.2s]" />
        <Sunflower className="-top-22 left-44 sm:left-56 scale-90 hidden sm:flex [animation-delay:2.4s]" />
        <Sunflower className="-top-20 right-44 sm:right-60 scale-75 hidden sm:flex [animation-delay:0.8s]" />
        <Sunflower className="-top-22 right-22 sm:right-36 scale-85 [animation-delay:1.8s]" />
        <Sunflower className="-top-24 right-6 sm:right-14 scale-100 [animation-delay:2.8s]" />
      </div>
    ),
  };
}