export type Region = 'Asia' | 'Europe' | 'Africa' | 'North America' | 'South America' | 'Oceania';

export interface City {
  name: string;
  country: string;
  lat: number;
  lng: number;
  region?: Region;
}

// The ten cities with name labels on the globe (tap one for its 30-day snapshot).
export const majorCities: City[] = [
  { name: 'New Delhi', country: 'India', lat: 28.6139, lng: 77.2090, region: 'Asia' },
  { name: 'Mumbai', country: 'India', lat: 19.0760, lng: 72.8777, region: 'Asia' },
  { name: 'Hyderabad', country: 'India', lat: 17.3850, lng: 78.4867, region: 'Asia' },
  { name: 'Bangalore', country: 'India', lat: 12.9716, lng: 77.5946, region: 'Asia' },
  { name: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707, region: 'Asia' },
  { name: 'Kolkata', country: 'India', lat: 22.5726, lng: 88.3639, region: 'Asia' },
  { name: 'London', country: 'UK', lat: 51.5074, lng: -0.1278, region: 'Europe' },
  { name: 'New York', country: 'USA', lat: 40.7128, lng: -74.0060, region: 'North America' },
  { name: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503, region: 'Asia' },
  { name: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093, region: 'Oceania' }
];

const c = (name: string, country: string, lat: number, lng: number, region: Region): City => ({ name, country, lat, lng, region });

// The 50 cities whose live AQI colours the dots on the globe and fills the world list (one request for all).
export const dotCities: City[] = [
  ...majorCities,
  c('Beijing', 'China', 39.9042, 116.4074, 'Asia'), c('Shanghai', 'China', 31.2304, 121.4737, 'Asia'), c('Hong Kong', 'China', 22.3193, 114.1694, 'Asia'), c('Seoul', 'South Korea', 37.5665, 126.978, 'Asia'),
  c('Bangkok', 'Thailand', 13.7563, 100.5018, 'Asia'), c('Singapore', 'Singapore', 1.3521, 103.8198, 'Asia'), c('Jakarta', 'Indonesia', -6.2088, 106.8456, 'Asia'), c('Manila', 'Philippines', 14.5995, 120.9842, 'Asia'),
  c('Hanoi', 'Vietnam', 21.0278, 105.8342, 'Asia'), c('Dhaka', 'Bangladesh', 23.8103, 90.4125, 'Asia'), c('Karachi', 'Pakistan', 24.8607, 67.0011, 'Asia'), c('Lahore', 'Pakistan', 31.5204, 74.3587, 'Asia'),
  c('Kathmandu', 'Nepal', 27.7172, 85.324, 'Asia'), c('Dubai', 'UAE', 25.2048, 55.2708, 'Asia'), c('Tehran', 'Iran', 35.6892, 51.389, 'Asia'), c('Cairo', 'Egypt', 30.0444, 31.2357, 'Africa'),
  c('Lagos', 'Nigeria', 6.5244, 3.3792, 'Africa'), c('Nairobi', 'Kenya', -1.2921, 36.8219, 'Africa'), c('Johannesburg', 'South Africa', -26.2041, 28.0473, 'Africa'), c('Istanbul', 'Turkey', 41.0082, 28.9784, 'Europe'),
  c('Moscow', 'Russia', 55.7558, 37.6173, 'Europe'), c('Paris', 'France', 48.8566, 2.3522, 'Europe'), c('Berlin', 'Germany', 52.52, 13.405, 'Europe'), c('Madrid', 'Spain', 40.4168, -3.7038, 'Europe'),
  c('Rome', 'Italy', 41.9028, 12.4964, 'Europe'), c('Stockholm', 'Sweden', 59.3293, 18.0686, 'Europe'), c('Los Angeles', 'USA', 34.0522, -118.2437, 'North America'), c('Chicago', 'USA', 41.8781, -87.6298, 'North America'),
  c('Toronto', 'Canada', 43.6532, -79.3832, 'North America'), c('Mexico City', 'Mexico', 19.4326, -99.1332, 'North America'), c('Bogotá', 'Colombia', 4.711, -74.0721, 'South America'), c('Lima', 'Peru', -12.0464, -77.0428, 'South America'),
  c('São Paulo', 'Brazil', -23.5505, -46.6333, 'South America'), c('Buenos Aires', 'Argentina', -34.6037, -58.3816, 'South America'), c('Santiago', 'Chile', -33.4489, -70.6693, 'South America'), c('Melbourne', 'Australia', -37.8136, 144.9631, 'Oceania'),
  c('Auckland', 'New Zealand', -36.8485, 174.7633, 'Oceania'), c('Reykjavík', 'Iceland', 64.1466, -21.9426, 'Europe'), c('Anchorage', 'USA', 61.2181, -149.9003, 'North America'), c('Honolulu', 'USA', 21.3069, -157.8583, 'North America'),
];

export const REGIONS: Region[] = ['Asia', 'Europe', 'Africa', 'North America', 'South America', 'Oceania'];
