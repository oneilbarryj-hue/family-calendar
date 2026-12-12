import { Sun, CloudSun, Cloud, CloudFog, CloudDrizzle, CloudRain, CloudSnow, CloudLightning, Thermometer } from 'lucide-react'

// Open-Meteo weather codes (WMO) mapped to an icon and color
const SUN = '#f2a93b'
const GREY = '#98a0b8'
const BLUE = '#5a9be0'
const ICE = '#7bb8e8'
const STORM = '#8a74d6'

function pick(code) {
  if (code === 0) return [Sun, SUN]
  if (code === 1 || code === 2) return [CloudSun, SUN]
  if (code === 3) return [Cloud, GREY]
  if (code === 45 || code === 48) return [CloudFog, GREY]
  if ([51, 53, 55, 56, 57].includes(code)) return [CloudDrizzle, BLUE]
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return [CloudRain, BLUE]
  if ([71, 73, 75, 77, 85, 86].includes(code)) return [CloudSnow, ICE]
  if ([95, 96, 99].includes(code)) return [CloudLightning, STORM]
  return [Thermometer, GREY]
}

export default function WeatherIcon({ code, size = 16 }) {
  const [Icon, color] = pick(code)
  return <Icon size={size} color={color} strokeWidth={2.2} />
}
