export interface City {
  name: string;
  country: string;
  lat: number;
  lng: number;
}

export const majorCities: City[] = [
  { name: 'New Delhi', country: 'India', lat: 28.6139, lng: 77.2090 },
  { name: 'Mumbai', country: 'India', lat: 19.0760, lng: 72.8777 },
  { name: 'Hyderabad', country: 'India', lat: 17.3850, lng: 78.4867 },
  { name: 'Bangalore', country: 'India', lat: 12.9716, lng: 77.5946 },
  { name: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707 },
  { name: 'Kolkata', country: 'India', lat: 22.5726, lng: 88.3639 },
  { name: 'London', country: 'UK', lat: 51.5074, lng: -0.1278 },
  { name: 'New York', country: 'USA', lat: 40.7128, lng: -74.0060 },
  { name: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
  { name: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 }
];

// Extra cities for the coloured dots on the globe (live AQI, one request for all). Not clickable labels.
export const dotCities: { lat: number; lng: number }[] = [
  ...majorCities,
  { lat: 39.9042, lng: 116.4074 }, { lat: 31.2304, lng: 121.4737 }, { lat: 22.3193, lng: 114.1694 }, { lat: 37.5665, lng: 126.978 },
  { lat: 13.7563, lng: 100.5018 }, { lat: 1.3521, lng: 103.8198 }, { lat: -6.2088, lng: 106.8456 }, { lat: 14.5995, lng: 120.9842 },
  { lat: 21.0278, lng: 105.8342 }, { lat: 23.8103, lng: 90.4125 }, { lat: 24.8607, lng: 67.0011 }, { lat: 31.5204, lng: 74.3587 },
  { lat: 27.7172, lng: 85.324 }, { lat: 25.2048, lng: 55.2708 }, { lat: 35.6892, lng: 51.389 }, { lat: 30.0444, lng: 31.2357 },
  { lat: 6.5244, lng: 3.3792 }, { lat: -1.2921, lng: 36.8219 }, { lat: -26.2041, lng: 28.0473 }, { lat: 41.0082, lng: 28.9784 },
  { lat: 55.7558, lng: 37.6173 }, { lat: 48.8566, lng: 2.3522 }, { lat: 52.52, lng: 13.405 }, { lat: 40.4168, lng: -3.7038 },
  { lat: 41.9028, lng: 12.4964 }, { lat: 59.3293, lng: 18.0686 }, { lat: 34.0522, lng: -118.2437 }, { lat: 41.8781, lng: -87.6298 },
  { lat: 43.6532, lng: -79.3832 }, { lat: 19.4326, lng: -99.1332 }, { lat: 4.711, lng: -74.0721 }, { lat: -12.0464, lng: -77.0428 },
  { lat: -23.5505, lng: -46.6333 }, { lat: -34.6037, lng: -58.3816 }, { lat: -33.4489, lng: -70.6693 }, { lat: -37.8136, lng: 144.9631 },
  { lat: -36.8485, lng: 174.7633 }, { lat: 64.1466, lng: -21.9426 }, { lat: 61.2181, lng: -149.9003 }, { lat: 21.3069, lng: -157.8583 },
];
