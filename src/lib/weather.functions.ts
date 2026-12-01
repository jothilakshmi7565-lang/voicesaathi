import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const weatherResponseSchema = z.object({
  current: z.object({
    temperature_2m: z.number(),
    relative_humidity_2m: z.number(),
    precipitation: z.number(),
    weather_code: z.number(),
    wind_speed_10m: z.number(),
  }),
  daily: z
    .object({
      temperature_2m_max: z.array(z.number().nullable()).optional(),
      temperature_2m_min: z.array(z.number().nullable()).optional(),
      precipitation_probability_max: z.array(z.number().nullable()).optional(),
    })
    .optional(),
});

export const getLocalWeather = createServerFn({ method: "POST" })
  .inputValidator((input) => locationSchema.parse(input))
  .handler(async ({ data }) => {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.searchParams.set("latitude", String(data.latitude));
    url.searchParams.set("longitude", String(data.longitude));
    url.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
    );
    url.searchParams.set(
      "daily",
      "temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    );
    url.searchParams.set("forecast_days", "1");
    url.searchParams.set("timezone", "auto");

    try {
      const response = await fetch(url, { redirect: "follow" });
      if (!response.ok) return { error: true as const };

      const parsed = weatherResponseSchema.safeParse(await response.json());
      if (!parsed.success) return { error: true as const };

      const { current, daily } = parsed.data;
      return {
        error: false as const,
        temperature: current.temperature_2m,
        humidity: current.relative_humidity_2m,
        precipitation: current.precipitation,
        weatherCode: current.weather_code,
        wind: current.wind_speed_10m,
        high: daily?.temperature_2m_max?.at(0) ?? null,
        low: daily?.temperature_2m_min?.at(0) ?? null,
        rainProbability: daily?.precipitation_probability_max?.at(0) ?? null,
      };
    } catch {
      return { error: true as const };
    }
  });